/**
 * poolStore storage adapter (localStorage preview + pluggable Firebase Firestore driver).
 * Implements docs/TECH_SPEC.md §1, §2, §4, and §5.
 *
 * Security & privacy guardrails:
 * - Only canonical https:// pickle.com/i/<code> URLs (or subdomains) are accepted.
 * - Only whitelisted link schema fields are stored; never raw pasted text.
 * - The public Firebase Web config lives in firebaseConfig.js; missing/placeholder config falls back to preview mode.
 */

import { validateAndNormalizeUrl } from './linkParser.js?v=20261226-2';
import { FIREBASE_CONFIG } from './firebaseConfig.js?v=20261226-2';
import { loadFirebaseModules } from './firebaseLoader.js?v=20261226-2';

export const MAX_LINKS = 100;
export const COOLDOWN_MS = 60_000;
export const EXHAUSTED_THRESHOLD = 3;
export const PREVIEW_STORAGE_KEY = 'pickle_pool_preview_state_v1';
export const DEVICE_ID_STORAGE_KEY = 'pickle_pool_device_id_v1';
export const LIVE_STATE_STORAGE_KEY = 'pickle_pool_live_state_v1';

export const STORE_CONSTANTS = Object.freeze({
  MAX_LINKS,
  COOLDOWN_MS,
  EXHAUSTED_THRESHOLD,
  PREVIEW_STORAGE_KEY,
  DEVICE_ID_STORAGE_KEY,
  LIVE_STATE_STORAGE_KEY,
});

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;
const REQUIRED_FIREBASE_KEYS = ['apiKey', 'authDomain', 'projectId', 'appId'];
const PLACEHOLDER_VALUE_RE = /^(?:your[_-]|replace[_-]|todo|tbd|changeme|placeholder|<.*>|xxx+)/i;

function createNullMap(source) {
  const map = Object.create(null);
  if (source && typeof source === 'object' && !Array.isArray(source)) {
    for (const key of Object.keys(source)) {
      map[key] = source[key];
    }
  }
  return map;
}

function toPlainObject(map) {
  const out = {};
  if (map && typeof map === 'object') {
    for (const key of Object.keys(map)) {
      Object.defineProperty(out, key, {
        value: map[key],
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
  }
  return out;
}

function toUtcDayKey(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Create a Firestore-Timestamp-compatible object so preview and live drivers share the same shape.
 *
 * @param {number} ms
 */
export function toTimestampLike(ms) {
  const value = Number.isFinite(ms) ? ms : Date.now();
  return {
    seconds: Math.floor(value / 1000),
    nanoseconds: Math.floor((value % 1000) * 1e6),
    toMillis: () => value,
    toDate: () => new Date(value),
  };
}

function timestampToMs(value) {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value.toMillis === 'function') {
    const ms = value.toMillis();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value.toDate === 'function') {
    const ms = value.toDate().getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value.seconds === 'number' && Number.isFinite(value.seconds)) {
    const nanos = typeof value.nanoseconds === 'number' && Number.isFinite(value.nanoseconds)
      ? value.nanoseconds
      : 0;
    return value.seconds * 1000 + Math.floor(nanos / 1e6);
  }
  return null;
}

function resolveDefaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function generateRandomId(prefix) {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return `${prefix}_${cryptoObj.randomUUID()}`;
  }
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const bytes = new Uint8Array(12);
    cryptoObj.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${prefix}_${hex}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function normalizeDeviceId(value) {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim();
}

function isPlaceholderValue(value) {
  const trimmed = value.trim();
  if (!trimmed) {
    return true;
  }
  if (PLACEHOLDER_VALUE_RE.test(trimmed)) {
    return true;
  }
  if (/example\.com|example\.firebaseapp\.com|your-project/i.test(trimmed)) {
    return true;
  }
  return false;
}

/**
 * Check whether a Firebase config object looks usable and non-placeholder.
 * Never validates by making network calls or hardcoding secrets.
 *
 * @param {unknown} config
 * @returns {boolean}
 */
export function hasValidFirebaseConfig(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    return false;
  }
  for (const key of REQUIRED_FIREBASE_KEYS) {
    const value = config[key];
    if (typeof value !== 'string' || isPlaceholderValue(value)) {
      return false;
    }
  }
  if (config.apiKey.trim().length < 10) {
    return false;
  }
  return true;
}

function validateSubmissionInput(normalizedUrl, urlHash) {
  const urlResult = validateAndNormalizeUrl(normalizedUrl);
  if (!urlResult.ok) {
    return {
      ok: false,
      error: 'invalid_url',
      message: 'Only valid https:// pickle.com/i/<code> invite links are allowed.',
    };
  }
  if (typeof normalizedUrl !== 'string' || normalizedUrl.trim() !== urlResult.url) {
    return {
      ok: false,
      error: 'invalid_url',
      message: 'URL must be normalized before submission.',
    };
  }
  if (typeof urlHash !== 'string' || !SHA256_HEX_RE.test(urlHash)) {
    return {
      ok: false,
      error: 'invalid_hash',
      message: 'urlHash must be a 64-character lowercase SHA-256 hex string.',
    };
  }
  return {
    ok: true,
    url: urlResult.url,
    host: urlResult.host,
    urlHash,
  };
}

function validateUrlHash(urlHash) {
  if (typeof urlHash !== 'string' || !SHA256_HEX_RE.test(urlHash)) {
    return {
      ok: false,
      error: 'invalid_hash',
      message: 'urlHash must be a 64-character lowercase SHA-256 hex string.',
    };
  }
  return { ok: true, urlHash };
}

function computeCooldown(lastSubmittedAtMs, nowMs, cooldownMs) {
  if (!Number.isFinite(lastSubmittedAtMs)) {
    return {
      active: false,
      lastSubmittedAtMs: null,
      cooldownUntil: null,
      remainingSeconds: 0,
    };
  }
  const elapsedMs = nowMs - lastSubmittedAtMs;
  if (elapsedMs < cooldownMs) {
    const remainingMs = cooldownMs - elapsedMs;
    return {
      active: true,
      lastSubmittedAtMs,
      cooldownUntil: lastSubmittedAtMs + cooldownMs,
      remainingSeconds: Math.max(1, Math.ceil(remainingMs / 1000)),
    };
  }
  return {
    active: false,
    lastSubmittedAtMs,
    cooldownUntil: lastSubmittedAtMs + cooldownMs,
    remainingSeconds: 0,
  };
}

function compareLinksDesc(a, b) {
  const aMs = timestampToMs(a.createdAt) ?? 0;
  const bMs = timestampToMs(b.createdAt) ?? 0;
  if (bMs !== aMs) {
    return bMs - aMs;
  }
  if (a.urlHash < b.urlHash) {
    return -1;
  }
  if (a.urlHash > b.urlHash) {
    return 1;
  }
  return 0;
}

function createEmptyPreviewState() {
  return {
    version: 1,
    links: createNullMap(),
    reports: createNullMap(),
    submitLogs: createNullMap(),
  };
}

function sanitizePreviewRecord(urlHash, raw) {
  if (!SHA256_HEX_RE.test(urlHash) || !raw || typeof raw !== 'object') {
    return null;
  }
  const urlResult = validateAndNormalizeUrl(raw.url);
  if (!urlResult.ok) {
    return null;
  }
  const createdAtMs = Number.isFinite(raw.createdAtMs) ? raw.createdAtMs : null;
  if (createdAtMs === null) {
    return null;
  }
  const reportCount = Number.isInteger(raw.reportCount) && raw.reportCount >= 0 ? raw.reportCount : 0;
  const status = reportCount >= EXHAUSTED_THRESHOLD || raw.status === 'exhausted' ? 'exhausted' : 'active';
  const lastReportedAtMs = Number.isFinite(raw.lastReportedAtMs) ? raw.lastReportedAtMs : null;
  const dayKey = typeof raw.dayKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.dayKey)
    ? raw.dayKey
    : toUtcDayKey(createdAtMs);

  return {
    url: urlResult.url,
    host: urlResult.host,
    createdAtMs,
    dayKey,
    reportCount,
    status,
    lastReportedAtMs,
  };
}

function normalizePreviewState(parsed) {
  const state = createEmptyPreviewState();
  if (!parsed || typeof parsed !== 'object') {
    return state;
  }

  if (parsed.links && typeof parsed.links === 'object') {
    for (const urlHash of Object.keys(parsed.links)) {
      const record = sanitizePreviewRecord(urlHash, parsed.links[urlHash]);
      if (record) {
        state.links[urlHash] = record;
      }
    }
  }

  if (parsed.reports && typeof parsed.reports === 'object') {
    for (const urlHash of Object.keys(parsed.reports)) {
      if (!SHA256_HEX_RE.test(urlHash)) {
        continue;
      }
      const rawMap = parsed.reports[urlHash];
      if (rawMap && typeof rawMap === 'object' && !Array.isArray(rawMap)) {
        const cleanMap = createNullMap();
        for (const devId of Object.keys(rawMap)) {
          if (Number.isFinite(rawMap[devId])) {
            cleanMap[devId] = rawMap[devId];
          }
        }
        state.reports[urlHash] = cleanMap;
      }
    }
  }

  if (parsed.submitLogs && typeof parsed.submitLogs === 'object') {
    for (const devId of Object.keys(parsed.submitLogs)) {
      const entry = parsed.submitLogs[devId];
      if (entry && typeof entry === 'object' && Number.isFinite(entry.lastSubmittedAtMs)) {
        state.submitLogs[devId] = { lastSubmittedAtMs: entry.lastSubmittedAtMs };
      }
    }
  }

  return state;
}

function serializePreviewState(state) {
  const links = createNullMap();
  for (const urlHash of Object.keys(state.links)) {
    const rec = state.links[urlHash];
    links[urlHash] = {
      url: rec.url,
      host: rec.host,
      createdAtMs: rec.createdAtMs,
      dayKey: rec.dayKey,
      reportCount: rec.reportCount,
      status: rec.status,
      lastReportedAtMs: rec.lastReportedAtMs,
    };
  }

  const reports = createNullMap();
  for (const urlHash of Object.keys(state.reports)) {
    reports[urlHash] = toPlainObject(state.reports[urlHash]);
  }

  const submitLogs = createNullMap();
  for (const devId of Object.keys(state.submitLogs)) {
    submitLogs[devId] = {
      lastSubmittedAtMs: state.submitLogs[devId].lastSubmittedAtMs,
    };
  }

  return JSON.stringify({
    version: 1,
    links,
    reports,
    submitLogs,
  });
}

function toPublicPreviewLink(urlHash, record, reportsMap, deviceId) {
  const reportedByMe = Boolean(
    reportsMap && deviceId && Object.hasOwn(reportsMap, deviceId)
  );
  return {
    id: urlHash,
    urlHash,
    url: record.url,
    host: record.host,
    createdAt: toTimestampLike(record.createdAtMs),
    dayKey: record.dayKey,
    reportCount: record.reportCount,
    status: record.status,
    lastReportedAt: record.lastReportedAtMs !== null ? toTimestampLike(record.lastReportedAtMs) : null,
    reportedByMe,
  };
}

/**
 * Build a localStorage-backed preview poolStore driver (with automatic in-memory fallback).
 * Supports simulating multiple device IDs for report/cooldown verification.
 *
 * @param {{
 *   storage?: { getItem: (k: string) => string | null, setItem: (k: string, v: string) => void, removeItem?: (k: string) => void } | null,
 *   storageKey?: string,
 *   deviceIdStorageKey?: string,
 *   deviceId?: string,
 *   getDeviceId?: () => string,
 *   now?: () => number,
 *   cooldownMs?: number,
 *   exhaustedThreshold?: number,
 *   maxLinks?: number,
 *   fallbackReason?: string | null,
 * }} [options]
 */
export function createPreviewDriver(options = {}) {
  const storage = options.storage === undefined ? resolveDefaultStorage() : options.storage;
  const storageKey = options.storageKey || PREVIEW_STORAGE_KEY;
  const deviceIdStorageKey = options.deviceIdStorageKey || DEVICE_ID_STORAGE_KEY;
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const cooldownMs = Number.isFinite(options.cooldownMs) && options.cooldownMs >= 0
    ? options.cooldownMs
    : COOLDOWN_MS;
  const exhaustedThreshold = Number.isInteger(options.exhaustedThreshold) && options.exhaustedThreshold > 0
    ? options.exhaustedThreshold
    : EXHAUSTED_THRESHOLD;
  const maxLinks = Number.isInteger(options.maxLinks) && options.maxLinks > 0
    ? options.maxLinks
    : MAX_LINKS;
  const fallbackReason = options.fallbackReason ?? null;

  let memorySerialized = null;
  let internalDeviceId = normalizeDeviceId(options.deviceId);
  const subscribers = new Set();
  let storageListenerAttached = false;

  function resolveCurrentDeviceId() {
    if (typeof options.getDeviceId === 'function') {
      const provided = normalizeDeviceId(options.getDeviceId());
      if (provided) {
        return provided;
      }
    }
    if (internalDeviceId) {
      return internalDeviceId;
    }
    if (storage) {
      try {
        const stored = normalizeDeviceId(storage.getItem(deviceIdStorageKey));
        if (stored) {
          internalDeviceId = stored;
          return internalDeviceId;
        }
      } catch {
        // Ignore storage read failures and fall back to ephemeral in-memory ID.
      }
    }
    internalDeviceId = generateRandomId('dev');
    if (storage) {
      try {
        storage.setItem(deviceIdStorageKey, internalDeviceId);
      } catch {
        // Ignore storage write failures.
      }
    }
    return internalDeviceId;
  }

  function readState() {
    let raw = null;
    if (storage) {
      try {
        raw = storage.getItem(storageKey);
      } catch (err) {
        return { state: createEmptyPreviewState(), error: err };
      }
    } else {
      raw = memorySerialized;
    }

    if (!raw) {
      return { state: createEmptyPreviewState(), error: null };
    }

    try {
      const parsed = JSON.parse(raw);
      return { state: normalizePreviewState(parsed), error: null };
    } catch (err) {
      return { state: createEmptyPreviewState(), error: err };
    }
  }

  function writeState(state) {
    const serialized = serializePreviewState(state);
    if (storage) {
      try {
        storage.setItem(storageKey, serialized);
        memorySerialized = serialized;
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: 'storage_error',
          message: err?.message || 'Failed to persist preview pool state.',
        };
      }
    }
    memorySerialized = serialized;
    return { ok: true };
  }

  function buildSnapshot(state, deviceId) {
    const list = [];
    for (const urlHash of Object.keys(state.links)) {
      const record = state.links[urlHash];
      list.push(toPublicPreviewLink(urlHash, record, state.reports[urlHash], deviceId));
    }
    list.sort(compareLinksDesc);
    return list.slice(0, maxLinks);
  }

  function emitAll() {
    if (subscribers.size === 0) {
      return;
    }
    const { state, error } = readState();
    const deviceId = resolveCurrentDeviceId();
    if (error) {
      for (const sub of subscribers) {
        if (typeof sub.onError === 'function') {
          sub.onError(error);
        }
      }
    }
    const snapshot = buildSnapshot(state, deviceId);
    for (const sub of subscribers) {
      sub.onUpdate(snapshot.map((item) => ({ ...item })));
    }
  }

  function handleWindowStorage(event) {
    if (!event || event.key === null || event.key === storageKey || event.key === deviceIdStorageKey) {
      emitAll();
    }
  }

  function ensureStorageListener() {
    if (storageListenerAttached || typeof globalThis.addEventListener !== 'function') {
      return;
    }
    globalThis.addEventListener('storage', handleWindowStorage);
    storageListenerAttached = true;
  }

  function removeStorageListenerIfIdle() {
    if (!storageListenerAttached || subscribers.size > 0) {
      return;
    }
    if (typeof globalThis.removeEventListener === 'function') {
      globalThis.removeEventListener('storage', handleWindowStorage);
    }
    storageListenerAttached = false;
  }

  return {
    mode: 'preview',
    fallbackReason,

    getDeviceId() {
      return resolveCurrentDeviceId();
    },

    setDeviceId(nextDeviceId) {
      const normalized = normalizeDeviceId(nextDeviceId);
      if (!normalized) {
        return {
          ok: false,
          error: 'invalid_device_id',
          message: 'Device ID must be a non-empty string.',
        };
      }
      internalDeviceId = normalized;
      if (storage) {
        try {
          storage.setItem(deviceIdStorageKey, normalized);
        } catch {
          // Keep in-memory override even if storage is unavailable.
        }
      }
      emitAll();
      return { ok: true, deviceId: normalized };
    },

    getCooldownState() {
      const { state } = readState();
      const deviceId = resolveCurrentDeviceId();
      const logEntry = Object.hasOwn(state.submitLogs, deviceId)
        ? state.submitLogs[deviceId]
        : null;
      return computeCooldown(logEntry?.lastSubmittedAtMs ?? null, now(), cooldownMs);
    },

    subscribeLinks(onUpdate, onError) {
      if (typeof onUpdate !== 'function') {
        throw new TypeError('onUpdate callback must be a function');
      }
      const subscriber = { onUpdate, onError };
      subscribers.add(subscriber);
      ensureStorageListener();

      const { state, error } = readState();
      if (error && typeof onError === 'function') {
        onError(error);
      }
      const snapshot = buildSnapshot(state, resolveCurrentDeviceId());
      onUpdate(snapshot.map((item) => ({ ...item })));

      return () => {
        subscribers.delete(subscriber);
        removeStorageListenerIfIdle();
      };
    },

    async submitLink(normalizedUrl, urlHash) {
      const validated = validateSubmissionInput(normalizedUrl, urlHash);
      if (!validated.ok) {
        return validated;
      }

      const { state } = readState();

      // Enforce duplicate check first so re-submitting an existing link always reports duplicate
      // without overwriting the original record or resetting cooldown.
      if (Object.hasOwn(state.links, validated.urlHash)) {
        return {
          ok: false,
          error: 'duplicate',
          message: 'This invite link already exists in the pool.',
        };
      }

      const nowMs = now();
      const deviceId = resolveCurrentDeviceId();
      const logEntry = Object.hasOwn(state.submitLogs, deviceId)
        ? state.submitLogs[deviceId]
        : null;
      const cooldown = computeCooldown(logEntry?.lastSubmittedAtMs ?? null, nowMs, cooldownMs);

      if (cooldown.active) {
        return {
          ok: false,
          error: 'cooldown',
          remainingSeconds: cooldown.remainingSeconds,
          cooldownUntil: cooldown.cooldownUntil,
          message: `Please wait ${cooldown.remainingSeconds}s before submitting another link.`,
        };
      }

      const record = {
        url: validated.url,
        host: validated.host,
        createdAtMs: nowMs,
        dayKey: toUtcDayKey(nowMs),
        reportCount: 0,
        status: 'active',
        lastReportedAtMs: null,
      };

      state.links[validated.urlHash] = record;
      state.submitLogs[deviceId] = { lastSubmittedAtMs: nowMs };

      const writeResult = writeState(state);
      if (!writeResult.ok) {
        return writeResult;
      }

      const publicLink = toPublicPreviewLink(
        validated.urlHash,
        record,
        state.reports[validated.urlHash],
        deviceId
      );
      emitAll();

      return {
        ok: true,
        link: publicLink,
        cooldownUntil: nowMs + cooldownMs,
      };
    },

    async reportInvalid(urlHash) {
      const validatedHash = validateUrlHash(urlHash);
      if (!validatedHash.ok) {
        return validatedHash;
      }

      const { state } = readState();
      if (!Object.hasOwn(state.links, validatedHash.urlHash)) {
        return {
          ok: false,
          error: 'not_found',
          message: 'Invite link was not found.',
        };
      }

      const record = state.links[validatedHash.urlHash];
      const deviceId = resolveCurrentDeviceId();
      if (!Object.hasOwn(state.reports, validatedHash.urlHash)) {
        state.reports[validatedHash.urlHash] = createNullMap();
      }
      const linkReports = state.reports[validatedHash.urlHash];

      // Align with firestore.rules: updates are refused once status is 'exhausted'
      // or reportCount has reached the threshold (never increment past the cap).
      if (record.status === 'exhausted' || record.reportCount >= exhaustedThreshold) {
        return {
          ok: false,
          error: 'exhausted',
          reportCount: record.reportCount,
          status: 'exhausted',
          message: 'This invite link is already marked as exhausted.',
        };
      }

      if (Object.hasOwn(linkReports, deviceId)) {
        return {
          ok: false,
          error: 'already_reported',
          reportCount: record.reportCount,
          status: record.status,
          message: 'This device has already reported this link.',
        };
      }

      const nowMs = now();
      linkReports[deviceId] = nowMs;
      record.reportCount += 1;
      record.lastReportedAtMs = nowMs;
      if (record.reportCount >= exhaustedThreshold) {
        record.status = 'exhausted';
      }

      const writeResult = writeState(state);
      if (!writeResult.ok) {
        return writeResult;
      }

      const publicLink = toPublicPreviewLink(validatedHash.urlHash, record, linkReports, deviceId);
      emitAll();

      return {
        ok: true,
        link: publicLink,
        reportCount: record.reportCount,
        status: record.status,
        exhausted: record.status === 'exhausted',
      };
    },

    resetPreviewData() {
      memorySerialized = null;
      if (storage && typeof storage.removeItem === 'function') {
        try {
          storage.removeItem(storageKey);
        } catch (err) {
          return {
            ok: false,
            error: 'storage_error',
            message: err?.message || 'Failed to clear preview pool state.',
          };
        }
      } else if (storage) {
        writeState(createEmptyPreviewState());
      }
      emitAll();
      return { ok: true };
    },
  };
}

function createAbortError(payload) {
  const err = new Error(payload.message || payload.error);
  err.poolError = payload;
  return err;
}

function mapFirebaseError(err, fallbackCode = 'network_error') {
  if (err && err.poolError && typeof err.poolError.error === 'string') {
    return err.poolError;
  }
  const code = typeof err?.code === 'string' ? err.code : '';
  if (code === 'already-exists') {
    return {
      ok: false,
      error: 'duplicate',
      message: 'This invite link already exists in the pool.',
    };
  }
  if (code === 'permission-denied') {
    return {
      ok: false,
      error: 'permission_denied',
      message: err?.message || 'Write rejected by Firestore security rules.',
    };
  }
  if (code === 'auth/operation-not-allowed' || code.startsWith('auth/')) {
    return {
      ok: false,
      error: 'auth_error',
      message: err?.message || 'Anonymous authentication failed.',
    };
  }
  return {
    ok: false,
    error: fallbackCode,
    message: err?.message || 'Database operation failed.',
  };
}

function normalizeFirebaseModules(raw) {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const app = raw.app ?? raw;
  const auth = raw.auth ?? raw;
  const firestore = raw.firestore ?? raw;

  const hasApp = typeof app.initializeApp === 'function';
  const hasAuth = typeof auth.getAuth === 'function' && typeof auth.signInAnonymously === 'function';
  const hasFirestore =
    typeof firestore.getFirestore === 'function' &&
    typeof firestore.collection === 'function' &&
    typeof firestore.doc === 'function' &&
    typeof firestore.query === 'function' &&
    typeof firestore.orderBy === 'function' &&
    typeof firestore.limit === 'function' &&
    typeof firestore.onSnapshot === 'function' &&
    typeof firestore.runTransaction === 'function' &&
    typeof firestore.serverTimestamp === 'function';

  if (!hasApp || !hasAuth || !hasFirestore) {
    return null;
  }

  return { app, auth, firestore };
}

/**
 * Build a pluggable Firebase Firestore + Anonymous Auth driver.
 * Expects Firebase SDK functions via `options.firebaseModules` or `options.firebaseLoader`
 * so this module contains zero hardcoded credentials or unverified CDN URLs.
 *
 * @param {Record<string, unknown>} firebaseConfig
 * @param {{
 *   firebaseModules?: object,
 *   firebaseLoader?: () => Promise<object>,
 *   now?: () => number,
 *   cooldownMs?: number,
 *   exhaustedThreshold?: number,
 *   maxLinks?: number,
 * }} [options]
 */
export function createFirebaseDriver(firebaseConfig, options = {}) {
  if (!hasValidFirebaseConfig(firebaseConfig)) {
    throw new Error('createFirebaseDriver requires a valid non-placeholder firebaseConfig.');
  }

  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const cooldownMs = Number.isFinite(options.cooldownMs) && options.cooldownMs >= 0
    ? options.cooldownMs
    : COOLDOWN_MS;
  const exhaustedThreshold = Number.isInteger(options.exhaustedThreshold) && options.exhaustedThreshold > 0
    ? options.exhaustedThreshold
    : EXHAUSTED_THRESHOLD;
  const maxLinks = Number.isInteger(options.maxLinks) && options.maxLinks > 0
    ? options.maxLinks
    : MAX_LINKS;

  const storage = options.storage ?? (() => {
    try {
      return globalThis.localStorage ?? null;
    } catch {
      return null;
    }
  })();
  const liveStateKey = typeof options.liveStateStorageKey === 'string' && options.liveStateStorageKey
    ? options.liveStateStorageKey
    : LIVE_STATE_STORAGE_KEY;

  function loadLiveState() {
    try {
      const parsed = JSON.parse(storage?.getItem(liveStateKey) ?? 'null');
      return {
        reportedHashes: Array.isArray(parsed?.reportedHashes)
          ? parsed.reportedHashes.filter((hash) => typeof hash === 'string' && SHA256_HEX_RE.test(hash)).slice(-500)
          : [],
        lastSubmittedAtMs: Number.isFinite(parsed?.lastSubmittedAtMs) ? parsed.lastSubmittedAtMs : null,
      };
    } catch {
      return { reportedHashes: [], lastSubmittedAtMs: null };
    }
  }

  const initialLiveState = loadLiveState();
  let initPromise = null;
  let cachedUid = null;
  let lastSubmittedAtMs = initialLiveState.lastSubmittedAtMs;
  const reportedHashes = new Set(initialLiveState.reportedHashes);
  let lastDocsSnapshot = [];
  const subscribers = new Set();

  function saveLiveState() {
    try {
      storage?.setItem(liveStateKey, JSON.stringify({
        reportedHashes: [...reportedHashes].slice(-500),
        lastSubmittedAtMs,
      }));
    } catch {
      // Firestore rules remain authoritative if browser storage is unavailable.
    }
  }

  function getReportedSet() {
    return reportedHashes;
  }

  function markReported(urlHash) {
    reportedHashes.add(urlHash);
    saveLiveState();
  }

  function hydrateFirestoreDoc(urlHash, data, uid) {
    // Defense in depth: re-validate stored URLs so an unexpected non-pickle URL
    // can never become an href / window.open target. Invalid docs are dropped.
    const urlResult = validateAndNormalizeUrl(typeof data?.url === 'string' ? data.url : '');
    if (!urlResult.ok) {
      return null;
    }
    const reportedSet = getReportedSet();
    const reportCount = Number.isInteger(data?.reportCount) && data.reportCount >= 0 ? data.reportCount : 0;
    const status = reportCount >= exhaustedThreshold || data?.status === 'exhausted' ? 'exhausted' : 'active';
    const createdAtMs = timestampToMs(data?.createdAt);
    const lastReportedMs = timestampToMs(data?.lastReportedAt);

    return {
      id: urlHash,
      urlHash,
      url: urlResult.url,
      host: typeof data?.host === 'string' && data.host ? data.host : urlResult.host,
      createdAt: createdAtMs !== null ? toTimestampLike(createdAtMs) : null,
      dayKey: typeof data?.dayKey === 'string' ? data.dayKey : (createdAtMs !== null ? toUtcDayKey(createdAtMs) : ''),
      reportCount,
      status,
      lastReportedAt: lastReportedMs !== null ? toTimestampLike(lastReportedMs) : null,
      reportedByMe: reportedSet.has(urlHash),
    };
  }

  function emitSnapshot() {
    if (subscribers.size === 0) {
      return;
    }
    const items = lastDocsSnapshot
      .map((entry) => hydrateFirestoreDoc(entry.id, entry.data, cachedUid))
      .filter(Boolean)
      .sort(compareLinksDesc)
      .slice(0, maxLinks);

    for (const sub of subscribers) {
      sub.onUpdate(items.map((item) => ({ ...item })));
    }
  }

  async function ensureInitialized() {
    if (initPromise) {
      return initPromise;
    }
    initPromise = (async () => {
      const rawModules = options.firebaseModules
        ? options.firebaseModules
        : typeof options.firebaseLoader === 'function'
          ? await options.firebaseLoader()
          : null;

      const sdk = normalizeFirebaseModules(rawModules);
      if (!sdk) {
        throw createAbortError({
          ok: false,
          error: 'init_error',
          message: 'Firebase SDK modules are missing or incomplete.',
        });
      }

      const existingApps = typeof sdk.app.getApps === 'function' ? sdk.app.getApps() : [];
      const firebaseApp = existingApps.length > 0 && typeof sdk.app.getApp === 'function'
        ? sdk.app.getApp()
        : sdk.app.initializeApp(firebaseConfig);
      const auth = sdk.auth.getAuth(firebaseApp);
      const db = sdk.firestore.getFirestore(firebaseApp);

      let uid = auth.currentUser?.uid || null;
      if (!uid) {
        const cred = await sdk.auth.signInAnonymously(auth);
        uid = cred?.user?.uid || auth.currentUser?.uid || null;
      }
      if (!uid) {
        throw createAbortError({
          ok: false,
          error: 'auth_error',
          message: 'Anonymous authentication did not return a user UID.',
        });
      }
      cachedUid = uid;

      return { sdk, db, auth, uid };
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
    return initPromise;
  }

  return {
    mode: 'live',
    fallbackReason: null,

    getDeviceId() {
      return cachedUid;
    },

    setDeviceId() {
      return {
        ok: false,
        error: 'unsupported',
        message: 'Simulated device ID switching is only available in preview mode.',
      };
    },

    getCooldownState() {
      return computeCooldown(lastSubmittedAtMs, now(), cooldownMs);
    },

    subscribeLinks(onUpdate, onError) {
      if (typeof onUpdate !== 'function') {
        throw new TypeError('onUpdate callback must be a function');
      }
      const subscriber = { onUpdate, onError };
      subscribers.add(subscriber);

      let active = true;
      let firestoreUnsub = null;

      ensureInitialized()
        .then(({ sdk, db }) => {
          if (!active) {
            return;
          }
          const { collection, query, orderBy, limit, onSnapshot } = sdk.firestore;
          const linksQuery = query(
            collection(db, 'links'),
            orderBy('createdAt', 'desc'),
            limit(maxLinks)
          );
          firestoreUnsub = onSnapshot(
            linksQuery,
            (snapshot) => {
              if (!active) {
                return;
              }
              const docs = [];
              if (snapshot && Array.isArray(snapshot.docs)) {
                for (const d of snapshot.docs) {
                  docs.push({
                    id: d.id,
                    data: typeof d.data === 'function' ? d.data() : d.data,
                  });
                }
              }
              lastDocsSnapshot = docs;
              emitSnapshot();
            },
            (err) => {
              if (active && typeof onError === 'function') {
                onError(mapFirebaseError(err));
              }
            }
          );
        })
        .catch((err) => {
          if (active && typeof onError === 'function') {
            onError(mapFirebaseError(err, 'init_error'));
          }
        });

      return () => {
        active = false;
        subscribers.delete(subscriber);
        if (typeof firestoreUnsub === 'function') {
          firestoreUnsub();
        }
      };
    },

    async submitLink(normalizedUrl, urlHash) {
      const validated = validateSubmissionInput(normalizedUrl, urlHash);
      if (!validated.ok) {
        return validated;
      }

      try {
        const { sdk, db, uid } = await ensureInitialized();
        const { doc, runTransaction, serverTimestamp } = sdk.firestore;
        const linkRef = doc(db, 'links', validated.urlHash);
        const logRef = doc(db, 'submitLogs', uid);
        const nowMs = now();
        const dayKey = toUtcDayKey(nowMs);

        await runTransaction(db, async (tx) => {
          const linkSnap = await tx.get(linkRef);
          if (linkSnap.exists()) {
            throw createAbortError({
              ok: false,
              error: 'duplicate',
              message: 'This invite link already exists in the pool.',
            });
          }

          const logSnap = await tx.get(logRef);
          if (logSnap.exists()) {
            const logData = typeof logSnap.data === 'function' ? logSnap.data() : logSnap.data;
            const prevMs = timestampToMs(logData?.lastSubmittedAt);
            const cooldown = computeCooldown(prevMs, nowMs, cooldownMs);
            if (cooldown.active) {
              lastSubmittedAtMs = prevMs;
              throw createAbortError({
                ok: false,
                error: 'cooldown',
                remainingSeconds: cooldown.remainingSeconds,
                cooldownUntil: cooldown.cooldownUntil,
                message: `Please wait ${cooldown.remainingSeconds}s before submitting another link.`,
              });
            }
          }

          tx.set(linkRef, {
            url: validated.url,
            host: validated.host,
            createdAt: serverTimestamp(),
            dayKey,
            reportCount: 0,
            status: 'active',
            lastReportedAt: null,
          });
          tx.set(logRef, {
            lastSubmittedAt: serverTimestamp(),
          });
        });

        lastSubmittedAtMs = nowMs;
        saveLiveState();
        return {
          ok: true,
          link: {
            id: validated.urlHash,
            urlHash: validated.urlHash,
            url: validated.url,
            host: validated.host,
            createdAt: toTimestampLike(nowMs),
            dayKey,
            reportCount: 0,
            status: 'active',
            lastReportedAt: null,
            reportedByMe: false,
          },
          cooldownUntil: nowMs + cooldownMs,
        };
      } catch (err) {
        return mapFirebaseError(err);
      }
    },

    async reportInvalid(urlHash) {
      const validatedHash = validateUrlHash(urlHash);
      if (!validatedHash.ok) {
        return validatedHash;
      }

      try {
        const { sdk, db, uid } = await ensureInitialized();
        const { doc, runTransaction, serverTimestamp } = sdk.firestore;
        const linkRef = doc(db, 'links', validatedHash.urlHash);
        const reportRef = doc(db, 'links', validatedHash.urlHash, 'reports', uid);
        const nowMs = now();

        const txResult = await runTransaction(db, async (tx) => {
          const linkSnap = await tx.get(linkRef);
          if (!linkSnap.exists()) {
            throw createAbortError({
              ok: false,
              error: 'not_found',
              message: 'Invite link was not found.',
            });
          }

          const linkData = typeof linkSnap.data === 'function' ? linkSnap.data() : linkSnap.data;
          const currentCount = Number.isInteger(linkData?.reportCount) && linkData.reportCount >= 0
            ? linkData.reportCount
            : 0;
          const currentStatus = currentCount >= exhaustedThreshold || linkData?.status === 'exhausted'
            ? 'exhausted'
            : 'active';

          const reportSnap = await tx.get(reportRef);
          if (reportSnap.exists()) {
            markReported(validatedHash.urlHash);
            throw createAbortError({
              ok: false,
              error: 'already_reported',
              reportCount: currentCount,
              status: currentStatus,
              message: 'This device has already reported this link.',
            });
          }

          const nextCount = currentCount + 1;
          const nextStatus = nextCount >= exhaustedThreshold ? 'exhausted' : 'active';

          tx.set(reportRef, { createdAt: serverTimestamp() });
          tx.update(linkRef, {
            reportCount: nextCount,
            status: nextStatus,
            lastReportedAt: serverTimestamp(),
          });

          return { linkData, nextCount, nextStatus };
        });

        markReported(validatedHash.urlHash);
        const updatedData = {
          ...txResult.linkData,
          reportCount: txResult.nextCount,
          status: txResult.nextStatus,
          lastReportedAt: toTimestampLike(nowMs),
        };
        const updatedLink = hydrateFirestoreDoc(
          validatedHash.urlHash,
          updatedData,
          uid
        );
        // Sync the local snapshot cache before re-emitting so subscribers see the
        // new reportCount immediately instead of the stale pre-report value.
        const cachedEntry = lastDocsSnapshot.find((entry) => entry.id === validatedHash.urlHash);
        if (cachedEntry) {
          cachedEntry.data = updatedData;
        }
        emitSnapshot();

        return {
          ok: true,
          link: updatedLink,
          reportCount: txResult.nextCount,
          status: txResult.nextStatus,
          exhausted: txResult.nextStatus === 'exhausted',
        };
      } catch (err) {
        return mapFirebaseError(err);
      }
    },

    resetPreviewData() {
      return {
        ok: false,
        error: 'unsupported',
        message: 'resetPreviewData is only available in preview mode.',
      };
    },
  };
}

/**
 * Create a unified poolStore instance.
 * Automatically falls back to the localStorage preview driver when no real Firebase config
 * or SDK bindings are supplied.
 *
 * @param {{
 *   mode?: 'auto' | 'preview' | 'live',
 *   firebaseConfig?: Record<string, unknown> | null,
 *   firebaseModules?: object,
 *   firebaseLoader?: () => Promise<object>,
 *   storage?: object | null,
 *   storageKey?: string,
 *   deviceIdStorageKey?: string,
 *   deviceId?: string,
 *   getDeviceId?: () => string,
 *   now?: () => number,
 *   cooldownMs?: number,
 *   exhaustedThreshold?: number,
 *   maxLinks?: number,
 * }} [options]
 */
export function createPoolStore(options = {}) {
  const mode = options.mode || 'auto';
  const firebaseConfig = options.firebaseConfig !== undefined
    ? options.firebaseConfig
    : globalThis.__PICKLE_FIREBASE_CONFIG__ ?? null;

  if (mode === 'preview') {
    return createPreviewDriver({ ...options, fallbackReason: 'forced_preview' });
  }

  if (!firebaseConfig) {
    return createPreviewDriver({ ...options, fallbackReason: 'missing_config' });
  }

  if (!hasValidFirebaseConfig(firebaseConfig)) {
    return createPreviewDriver({ ...options, fallbackReason: 'placeholder_config' });
  }

  const hasSdk = Boolean(normalizeFirebaseModules(options.firebaseModules))
    || typeof options.firebaseLoader === 'function';

  if (!hasSdk) {
    return createPreviewDriver({ ...options, fallbackReason: 'missing_firebase_sdk' });
  }

  return createFirebaseDriver(firebaseConfig, options);
}

export const poolStore = createPoolStore({
  firebaseConfig: FIREBASE_CONFIG,
  firebaseLoader: loadFirebaseModules,
});
