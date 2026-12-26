/**
 * Pickle Invite Relay Pool — App Entry Point
 * Item #4 (ui-header): header brand & 5-locale switcher, share-page copy button
 * with Toast + manual-copy fallback, Hero live stats cards, and marquee wiring.
 * Item #7 (ui-submit): live invite-link extraction preview, multi-link notice,
 * poolStore.submitLink wiring, duplicate/cooldown/invalid/error feedback, and
 * 60-second cooldown countdown on the submit button.
 * Item #8 (ui-pool): poolStore.subscribeLinks wiring, Hero stats + marquee sync,
 * Latest relay card, active pool list with report action, and collapsed
 * exhausted section (reportInvalid wiring).
 * Item #9 (ui-states): loading state (no empty flash), friendly empty-pool CTA,
 * offline/error banner with retry, and network-restored notice.
 *
 * Security invariant: all dynamic text is written via textContent / value only.
 * Never interpolate user input or URLs into innerHTML.
 * Raw pasted text is never stored or persisted; only normalized URL + urlHash live in memory.
 */

import {
  SUPPORTED_LOCALES,
  DEFAULT_LOCALE,
  LOCALE_LABELS,
  detectLocale,
  saveLocale,
  t,
  formatRelativeTime,
  applyDocumentLocale,
} from './i18n.js?v=20261226-2';
import { parseInviteMessage } from './linkParser.js?v=20261226-2';
import { poolStore, COOLDOWN_MS } from './store.js?v=20261226-2';

const TOAST_DURATION_MS = 3200;

const STATUS_CLASS_MAP = Object.freeze({
  live: 'is-live',
  preview: 'is-preview',
  connecting: 'is-connecting',
  error: 'is-error',
});

const STATUS_KEY_MAP = Object.freeze({
  live: 'statStatusLive',
  preview: 'statStatusPreview',
  connecting: 'statStatusConnecting',
  error: 'statStatusError',
});

/**
 * Shared minimal UI state for header/hero/toast.
 * Expanded in items #5–#9 when poolStore is connected.
 */
const state = {
  locale: DEFAULT_LOCALE,
  activeCount: null,
  todayCount: null,
  statusMode: 'connecting',
  manualCopyValue: null,
  // Submit UI state (item #7). Never stores raw pasted message text.
  submit: {
    submitting: false,
    cooldownUntilMs: 0,
    cooldownTimerId: null,
    doc: null,
    parsed: null, // { url, urlHash, totalCount } | null
    parseSeq: 0,
    // { kind: 'preview', url, variant } | { kind: 'message', key, params, variant } | null
    feedback: null,
  },
  // Pool UI state (item #8) + loading/error/network state (item #9).
  pool: {
    links: [],
    loaded: false,
    loading: true,
    error: null,
    isOffline: false,
    statusMode: 'connecting',
    unsubscribe: null,
    tickTimerId: null,
    onlineHandler: null,
    offlineHandler: null,
    doc: null,
    win: null,
    store: null,
  },
};

/**
 * Safely set textContent on an element by ID.
 *
 * @param {Document} doc
 * @param {string} id
 * @param {string} text
 */
function setText(doc, id, text) {
  const el = doc.getElementById(id);
  if (el) el.textContent = text;
}

/**
 * Safely set an attribute on an element by ID.
 *
 * @param {Document} doc
 * @param {string} id
 * @param {string} attr
 * @param {string} value
 */
function setAttr(doc, id, attr, value) {
  const el = doc.getElementById(id);
  if (el) el.setAttribute(attr, value);
}

/**
 * Populate the language <select> options cleanly using DOM APIs (no innerHTML).
 *
 * @param {HTMLSelectElement | null} selectEl
 * @param {string} activeLocale
 * @param {Document} doc
 */
export function renderLanguageOptions(selectEl, activeLocale, doc = globalThis.document) {
  if (!selectEl || !doc) return;
  selectEl.replaceChildren();
  for (const code of SUPPORTED_LOCALES) {
    const option = doc.createElement('option');
    option.value = code;
    option.textContent = LOCALE_LABELS[code] ?? code;
    if (code === activeLocale) option.selected = true;
    selectEl.appendChild(option);
  }
  selectEl.value = activeLocale;
}

/**
 * Update Hero live stats cards and status indicator lamp.
 *
 * @param {{ activeCount?: number | null, todayCount?: number | null, statusMode?: 'live' | 'preview' | 'connecting' | 'error' }} next
 * @param {Document} [doc]
 */
export function updateHeroStats(next = {}, doc = globalThis.document) {
  if (Object.prototype.hasOwnProperty.call(next, 'activeCount')) {
    state.activeCount = next.activeCount;
  }
  if (Object.prototype.hasOwnProperty.call(next, 'todayCount')) {
    state.todayCount = next.todayCount;
  }
  if (next.statusMode && STATUS_KEY_MAP[next.statusMode]) {
    state.statusMode = next.statusMode;
  }

  if (!doc) return;

  setText(
    doc,
    'stat-active-value',
    typeof state.activeCount === 'number' && Number.isFinite(state.activeCount)
      ? String(state.activeCount)
      : '—'
  );
  setText(
    doc,
    'stat-today-value',
    typeof state.todayCount === 'number' && Number.isFinite(state.todayCount)
      ? String(state.todayCount)
      : '—'
  );

  const statusWrap = doc.getElementById('stat-status-value');
  if (statusWrap) {
    statusWrap.classList.remove('is-live', 'is-preview', 'is-connecting', 'is-error');
    statusWrap.classList.add(STATUS_CLASS_MAP[state.statusMode] ?? 'is-connecting');
  }
  setText(doc, 'stat-status-text', t(state.locale, STATUS_KEY_MAP[state.statusMode] ?? 'statStatusConnecting'));
}

/**
 * Apply the active locale to `<html lang>`, `<title>`, header, marquee,
 * hero stats labels, static sections, and any visible manual-copy fallback.
 *
 * @param {string} locale
 * @param {Document} [doc]
 * @returns {'zh-HK' | 'zh-CN' | 'en' | 'ko' | 'ja'}
 */
export function applyLocaleToDom(locale, doc = globalThis.document) {
  const activeLocale = applyDocumentLocale(locale, doc);
  state.locale = activeLocale;

  if (!doc) return activeLocale;

  setAttr(doc, 'meta-description', 'content', t(activeLocale, 'pageDescription'));
  setText(doc, 'skip-link', t(activeLocale, 'skipToContent'));

  // Header
  setAttr(doc, 'brand-link', 'aria-label', t(activeLocale, 'pageTitle'));
  setText(doc, 'brand-title', t(activeLocale, 'brandTitle'));
  setText(doc, 'lang-select-label', t(activeLocale, 'langLabel'));
  setText(doc, 'share-page-btn', t(activeLocale, 'sharePageBtn'));

  const langSelect = doc.getElementById('lang-select');
  if (langSelect && langSelect.value !== activeLocale) {
    langSelect.value = activeLocale;
  }

  // Marquee
  setAttr(doc, 'marquee-bar', 'aria-label', t(activeLocale, 'marqueeAriaLabel'));
  setText(doc, 'marquee-item-1', t(activeLocale, 'marqueeItem1'));
  setText(doc, 'marquee-item-2', t(activeLocale, 'marqueeItem2'));
  setText(doc, 'marquee-item-3', t(activeLocale, 'marqueeItem3'));

  // Hero & live stats
  setText(doc, 'hero-title', t(activeLocale, 'heroTitle'));
  setText(doc, 'hero-subtitle', t(activeLocale, 'heroSubtitle'));
  setText(doc, 'hero-cta-pool', t(activeLocale, 'heroCtaPool'));
  setText(doc, 'hero-cta-submit', t(activeLocale, 'heroCtaSubmit'));
  setAttr(doc, 'stats-grid', 'aria-label', t(activeLocale, 'statsAriaLabel'));
  setText(doc, 'stat-active-label', t(activeLocale, 'statActiveLabel'));
  setText(doc, 'stat-today-label', t(activeLocale, 'statTodayLabel'));
  setText(doc, 'stat-status-label', t(activeLocale, 'statStatusLabel'));
  updateHeroStats({}, doc);

  // Latest relay section static labels
  setText(doc, 'latest-relay-title', t(activeLocale, 'latestTitle'));
  setText(doc, 'latest-relay-placeholder', t(activeLocale, 'latestEmpty'));
  setText(doc, 'latest-copy-open-btn', t(activeLocale, 'copyAndOpen'));
  setText(doc, 'latest-copy-btn', t(activeLocale, 'copyBtn'));

  // Submit section static labels
  setText(doc, 'submit-title', t(activeLocale, 'submitTitle'));
  setText(doc, 'submit-hint', t(activeLocale, 'submitHint'));
  setText(doc, 'invite-input-label', t(activeLocale, 'submitInputLabel'));
  setAttr(doc, 'invite-input', 'placeholder', t(activeLocale, 'submitPlaceholder'));
  updateSubmitButton(doc);
  renderSubmitFeedback(doc);

  // Pool section static labels
  setText(doc, 'pool-title', t(activeLocale, 'poolTitle'));
  setText(doc, 'pool-list-placeholder', t(activeLocale, 'poolLoading'));
  setText(doc, 'exhausted-summary', t(activeLocale, 'exhaustedSectionTitle', { count: 0 }));
  setText(doc, 'exhausted-list-placeholder', t(activeLocale, 'exhaustedEmpty'));

  // Guide & rules
  setAttr(doc, 'guide-section', 'aria-label', t(activeLocale, 'guideAriaLabel'));
  setText(doc, 'steps-title', t(activeLocale, 'stepsTitle'));
  setText(doc, 'step-1', t(activeLocale, 'step1'));
  setText(doc, 'step-2', t(activeLocale, 'step2'));
  setText(doc, 'step-3', t(activeLocale, 'step3'));
  setText(doc, 'rules-title', t(activeLocale, 'rulesTitle'));
  setText(doc, 'rule-1', t(activeLocale, 'rule1'));
  setText(doc, 'rule-2', t(activeLocale, 'rule2'));
  setText(doc, 'rule-3', t(activeLocale, 'rule3'));

  // Footer
  setText(doc, 'footer-disclaimer', t(activeLocale, 'footerDisclaimer'));
  setText(doc, 'footer-share-btn', t(activeLocale, 'footerShareBtn'));

  // Re-render pool lists, latest relay, hero stats and marquee with the new locale.
  renderPoolSection(doc);

  // Refresh open manual copy fallback label/button if currently visible
  if (state.manualCopyValue !== null) {
    showManualCopyFallback(state.manualCopyValue, doc);
  }

  return activeLocale;
}

/**
 * Compute remaining submit cooldown in whole seconds (0 when inactive).
 *
 * @param {number} [nowMs]
 * @returns {number}
 */
function getSubmitRemainingSeconds(nowMs = Date.now()) {
  const until = state.submit.cooldownUntilMs;
  if (!Number.isFinite(until) || until <= 0) return 0;
  return Math.max(0, Math.ceil((until - nowMs) / 1000));
}

function stopCooldownTimer() {
  const timerId = state.submit.cooldownTimerId;
  if (timerId !== null && typeof globalThis.clearInterval === 'function') {
    globalThis.clearInterval(timerId);
  }
  state.submit.cooldownTimerId = null;
}

/**
 * Start a local cooldown countdown and keep the submit button disabled until it ends.
 *
 * @param {number} seconds
 * @param {Document} [doc]
 */
function startSubmitCooldown(seconds, doc = globalThis.document) {
  const safeSeconds = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  state.submit.cooldownUntilMs = safeSeconds > 0 ? Date.now() + safeSeconds * 1000 : 0;
  if (doc) state.submit.doc = doc;
  stopCooldownTimer();
  updateSubmitButton(doc);
  if (safeSeconds > 0 && typeof globalThis.setInterval === 'function') {
    state.submit.cooldownTimerId = globalThis.setInterval(() => {
      if (getSubmitRemainingSeconds() <= 0) {
        state.submit.cooldownUntilMs = 0;
        stopCooldownTimer();
      }
      updateSubmitButton(state.submit.doc ?? doc);
    }, 250);
  }
}

/**
 * Sync the submit button label/disabled state with submitting + cooldown status.
 *
 * @param {Document} [doc]
 */
export function updateSubmitButton(doc = globalThis.document) {
  const btn = doc?.getElementById('submit-btn');
  if (!btn) return;

  if (state.submit.submitting) {
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.textContent = t(state.locale, 'submitBtn');
    return;
  }

  btn.removeAttribute('aria-busy');
  const remaining = getSubmitRemainingSeconds();
  if (remaining > 0) {
    btn.disabled = true;
    btn.textContent = t(state.locale, 'submitCooldown', { seconds: remaining });
  } else {
    state.submit.cooldownUntilMs = 0;
    btn.disabled = false;
    btn.textContent = t(state.locale, 'submitBtn');
  }
}

/**
 * Render the submit feedback region using textContent only.
 *
 * @param {Document} [doc]
 */
export function renderSubmitFeedback(doc = globalThis.document) {
  const region = doc?.getElementById('submit-feedback');
  if (!region) return;

  region.classList.remove('is-info', 'is-success', 'is-warning', 'is-error');
  const feedback = state.submit.feedback;
  if (!feedback) {
    region.textContent = '';
    return;
  }

  let text = '';
  if (feedback.kind === 'preview') {
    text = `${t(state.locale, 'submitPreviewLabel')} ${feedback.url}`;
  } else {
    text = t(state.locale, feedback.key, feedback.params);
  }
  region.textContent = text;
  if (feedback.variant) {
    region.classList.add(`is-${feedback.variant}`);
  }
}

/**
 * Live-parse pasted text and update the normalized-link preview/error feedback.
 * Only the normalized URL + urlHash are kept in memory.
 *
 * @param {string} rawText
 * @param {Document} doc
 */
async function analyzeSubmitInput(rawText, doc) {
  const seq = ++state.submit.parseSeq;

  if (typeof rawText !== 'string' || !rawText.trim()) {
    state.submit.parsed = null;
    state.submit.feedback = null;
    renderSubmitFeedback(doc);
    return;
  }

  let result;
  try {
    result = await parseInviteMessage(rawText);
  } catch {
    result = { ok: false, reason: 'invalid_url' };
  }
  if (seq !== state.submit.parseSeq) return;

  if (!result || !result.ok || !result.primary) {
    state.submit.parsed = null;
    state.submit.feedback = {
      kind: 'message',
      key: 'submitErrorInvalid',
      params: {},
      variant: 'error',
    };
  } else {
    const primary = result.primary;
    state.submit.parsed = {
      url: primary.url,
      urlHash: primary.urlHash,
      totalCount: result.totalCount,
    };
    if (result.totalCount > 1) {
      state.submit.feedback = {
        kind: 'message',
        key: 'submitMultiNotice',
        params: { count: result.totalCount, url: primary.url },
        variant: 'warning',
      };
    } else {
      state.submit.feedback = {
        kind: 'preview',
        url: primary.url,
        variant: 'info',
      };
    }
  }
  renderSubmitFeedback(doc);
}

/**
 * Handle submit-form submission: re-parse, submit to poolStore, then update feedback/cooldown.
 *
 * @param {Event | null} event
 * @param {Document} doc
 * @param {object} store
 */
async function handleSubmitForm(event, doc, store) {
  if (event && typeof event.preventDefault === 'function') event.preventDefault();
  if (state.submit.submitting) return;

  const remaining = getSubmitRemainingSeconds();
  if (remaining > 0) {
    state.submit.feedback = {
      kind: 'message',
      key: 'submitErrorCooldown',
      params: { seconds: remaining },
      variant: 'warning',
    };
    renderSubmitFeedback(doc);
    updateSubmitButton(doc);
    return;
  }

  const input = doc.getElementById('invite-input');
  const rawText = input ? input.value : '';
  state.submit.parseSeq += 1; // invalidate any in-flight live parse
  state.submit.submitting = true;
  updateSubmitButton(doc);

  try {
    let parsed;
    try {
      parsed = await parseInviteMessage(rawText);
    } catch {
      parsed = { ok: false, reason: 'invalid_url' };
    }

    if (!parsed || !parsed.ok || !parsed.primary) {
      state.submit.parsed = null;
      state.submit.feedback = {
        kind: 'message',
        key: parsed && parsed.reason === 'empty' ? 'submitErrorEmpty' : 'submitErrorInvalid',
        params: {},
        variant: 'error',
      };
      renderSubmitFeedback(doc);
      return;
    }

    const primary = parsed.primary;
    state.submit.parsed = {
      url: primary.url,
      urlHash: primary.urlHash,
      totalCount: parsed.totalCount,
    };

    let result;
    try {
      result = await store.submitLink(primary.url, primary.urlHash);
    } catch {
      result = { ok: false, error: 'generic' };
    }

    if (result && result.ok) {
      if (input) input.value = '';
      state.submit.parsed = null;
      state.submit.feedback = {
        kind: 'message',
        key: 'submitSuccess',
        params: {},
        variant: 'success',
      };
      renderSubmitFeedback(doc);
      showToast(t(state.locale, 'submitSuccess'), 'success', doc);
      const cooldownSeconds =
        Number.isFinite(result.cooldownUntil)
          ? Math.max(1, Math.ceil((result.cooldownUntil - Date.now()) / 1000))
          : Math.round(COOLDOWN_MS / 1000);
      startSubmitCooldown(cooldownSeconds, doc);
      return;
    }

    const error = result?.error;
    if (error === 'duplicate') {
      // Do not touch cooldown state on duplicate.
      state.submit.feedback = {
        kind: 'message',
        key: 'submitErrorDuplicate',
        params: {},
        variant: 'warning',
      };
      renderSubmitFeedback(doc);
      showToast(t(state.locale, 'submitErrorDuplicate'), 'warning', doc);
      return;
    }

    if (error === 'cooldown') {
      const seconds =
        Number.isFinite(result.remainingSeconds) && result.remainingSeconds > 0
          ? Math.ceil(result.remainingSeconds)
          : Math.round(COOLDOWN_MS / 1000);
      state.submit.feedback = {
        kind: 'message',
        key: 'submitErrorCooldown',
        params: { seconds },
        variant: 'warning',
      };
      renderSubmitFeedback(doc);
      startSubmitCooldown(seconds, doc);
      return;
    }

    if (error === 'invalid_url' || error === 'invalid_hash') {
      state.submit.feedback = {
        kind: 'message',
        key: 'submitErrorInvalid',
        params: {},
        variant: 'error',
      };
      renderSubmitFeedback(doc);
      return;
    }

    state.submit.feedback = {
      kind: 'message',
      key: 'submitErrorGeneric',
      params: {},
      variant: 'error',
    };
    renderSubmitFeedback(doc);
    showToast(t(state.locale, 'submitErrorGeneric'), 'error', doc);
  } finally {
    state.submit.submitting = false;
    updateSubmitButton(doc);
  }
}

/**
 * Bind the submit form, textarea live parsing, and cooldown countdown.
 *
 * @param {Document} [doc]
 * @param {Window} [win]
 * @param {object} [store] poolStore-compatible adapter
 */
export function initSubmitSection(doc = globalThis.document, win = globalThis.window, store = poolStore) {
  if (!doc) return;
  state.submit.doc = doc;

  const form = doc.getElementById('submit-form');
  const input = doc.getElementById('invite-input');

  if (input) {
    input.addEventListener('input', () => {
      analyzeSubmitInput(input.value, doc);
    });
  }

  if (form) {
    form.addEventListener('submit', (event) => {
      handleSubmitForm(event, doc, store);
    });
  }

  // Restore an ongoing cooldown from the store (e.g. preview mode reload).
  try {
    if (store && typeof store.getCooldownState === 'function') {
      const cd = store.getCooldownState();
      if (cd && cd.active && Number.isFinite(cd.remainingSeconds) && cd.remainingSeconds > 0) {
        startSubmitCooldown(cd.remainingSeconds, doc);
      }
    }
  } catch {
    // Ignore store cooldown read failures; button stays enabled.
  }

  renderSubmitFeedback(doc);
  updateSubmitButton(doc);
}

/**
 * Convert poolStore timestamp-like values (Timestamp, {seconds}, number, Date, string) to ms.
 *
 * @param {unknown} value
 * @returns {number | null}
 */
function timestampToMs(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (typeof value === 'object') {
    if (typeof value.toMillis === 'function') {
      const ms = value.toMillis();
      return Number.isFinite(ms) ? ms : null;
    }
    if (typeof value.toDate === 'function') {
      const date = value.toDate();
      const ms = date instanceof Date ? date.getTime() : NaN;
      return Number.isFinite(ms) ? ms : null;
    }
    if (typeof value.seconds === 'number' && Number.isFinite(value.seconds)) {
      const nanos = typeof value.nanoseconds === 'number' && Number.isFinite(value.nanoseconds)
        ? value.nanoseconds
        : 0;
      return value.seconds * 1000 + Math.floor(nanos / 1e6);
    }
  }
  return null;
}

function sortLinksNewestFirst(links) {
  return [...links].sort((a, b) => (timestampToMs(b?.createdAt) ?? 0) - (timestampToMs(a?.createdAt) ?? 0));
}

function countLinksCreatedToday(links, nowMs = Date.now()) {
  const start = new Date(nowMs);
  start.setHours(0, 0, 0, 0);
  const startMs = start.getTime();
  const endMs = startMs + 86400000;
  let count = 0;
  for (const link of links) {
    const ms = timestampToMs(link?.createdAt);
    if (ms !== null && ms >= startMs && ms < endMs) count += 1;
  }
  return count;
}

function createButtonElement(doc, { id, className, text, onClick, disabled }) {
  const btn = doc.createElement('button');
  btn.type = 'button';
  if (id) {
    btn.id = id;
    btn.setAttribute('id', id);
  }
  btn.className = className;
  btn.textContent = text;
  btn.disabled = Boolean(disabled);
  if (typeof onClick === 'function' && !disabled) {
    btn.addEventListener('click', onClick);
  }
  return btn;
}

/**
 * Build an external link with target="_blank" and rel="noopener noreferrer" (safe DOM APIs only).
 */
function createExternalLinkElement(doc, href, text, className) {
  const link = doc.createElement('a');
  link.className = className;
  link.setAttribute('href', href);
  link.href = href;
  link.setAttribute('target', '_blank');
  link.target = '_blank';
  link.setAttribute('rel', 'noopener noreferrer');
  link.rel = 'noopener noreferrer';
  link.textContent = text;
  return link;
}

function copyLinkToClipboard(doc, win, url, copySuccessKey) {
  return copyTextWithFallback(url, {
    clipboard: win?.navigator?.clipboard,
    doc,
    successMessage: t(state.locale, copySuccessKey),
  });
}

/**
 * Report an invalid/full link via poolStore and show localized feedback.
 * Visual updates arrive through the subscribeLinks subscription.
 */
async function handleReportClick(urlHash, doc, win, store) {
  const activeStore = store ?? state.pool.store ?? poolStore;
  let result;
  try {
    result = await activeStore.reportInvalid(urlHash);
  } catch {
    result = { ok: false, error: 'generic' };
  }

  if (result && result.ok) {
    if (result.exhausted) {
      showToast(t(state.locale, 'reportExhausted'), 'warning', doc);
    } else {
      showToast(t(state.locale, 'reportSuccess'), 'success', doc);
    }
    return;
  }

  const error = result?.error;
  if (error === 'already_reported') {
    showToast(t(state.locale, 'reportDuplicate'), 'warning', doc);
  } else {
    showToast(t(state.locale, 'reportError'), 'error', doc);
  }
}

/**
 * Render the "Latest relay" section (latest active link + copy/open actions).
 */
function renderLatestRelay(doc, win, latest, store, loading = false) {
  const slot = doc.getElementById('latest-relay-slot');
  if (!slot) return;
  slot.replaceChildren();

  if (!latest) {
    const placeholder = doc.createElement('p');
    placeholder.id = 'latest-relay-placeholder';
    placeholder.className = loading ? 'muted-text pool-loading' : 'muted-text';
    placeholder.textContent = t(state.locale, loading ? 'poolLoading' : 'latestEmpty');
    slot.appendChild(placeholder);

    const row = doc.createElement('div');
    row.className = 'action-row';
    row.appendChild(createButtonElement(doc, {
      id: 'latest-copy-open-btn',
      className: 'btn btn-primary',
      text: t(state.locale, 'copyAndOpen'),
      disabled: true,
    }));
    row.appendChild(createButtonElement(doc, {
      id: 'latest-copy-btn',
      className: 'btn btn-secondary',
      text: t(state.locale, 'copyBtn'),
      disabled: true,
    }));
    slot.appendChild(row);
    return;
  }

  const urlEl = doc.createElement('p');
  urlEl.id = 'latest-relay-placeholder';
  urlEl.className = 'pool-url latest-url';
  urlEl.textContent = latest.url;
  slot.appendChild(urlEl);

  const meta = doc.createElement('p');
  meta.id = 'latest-relay-meta';
  meta.className = 'muted-text link-meta';
  const metaParts = [
    t(state.locale, 'latestBadge'),
    formatRelativeTime(latest.createdAt, state.locale),
  ];
  if (Number.isInteger(latest.reportCount) && latest.reportCount > 0) {
    metaParts.push(t(state.locale, 'reportCountLabel', { count: latest.reportCount }));
  }
  meta.textContent = metaParts.filter(Boolean).join(' · ');
  slot.appendChild(meta);

  const row = doc.createElement('div');
  row.className = 'action-row';
  row.appendChild(createButtonElement(doc, {
    id: 'latest-copy-open-btn',
    className: 'btn btn-primary',
    text: t(state.locale, 'copyAndOpen'),
    onClick: () => {
      if (win && typeof win.open === 'function') {
        try {
          win.open(latest.url, '_blank', 'noopener,noreferrer');
        } catch {
          // Ignore popup failures; copying still succeeds.
        }
      }
      copyLinkToClipboard(doc, win, latest.url, 'toastCopiedOpening');
    },
  }));
  row.appendChild(createButtonElement(doc, {
    id: 'latest-copy-btn',
    className: 'btn btn-secondary',
    text: t(state.locale, 'copyBtn'),
    onClick: () => {
      copyLinkToClipboard(doc, win, latest.url, 'toastCopied');
    },
  }));
  slot.appendChild(row);
}

/**
 * Build one pool card (active or exhausted) using DOM APIs only.
 */
function createPoolCardElement(doc, win, link, store, exhausted) {
  const item = doc.createElement('li');
  item.className = exhausted ? 'pool-item is-exhausted' : 'pool-item';
  if (link.urlHash) item.setAttribute('data-url-hash', link.urlHash);

  const urlEl = doc.createElement('p');
  urlEl.className = 'pool-url';
  urlEl.textContent = link.url;
  item.appendChild(urlEl);

  const meta = doc.createElement('p');
  meta.className = 'muted-text link-meta';
  const metaParts = [formatRelativeTime(link.createdAt, state.locale)];
  if (exhausted) {
    metaParts.push(t(state.locale, 'exhaustedBadge'));
  }
  if (Number.isInteger(link.reportCount) && link.reportCount > 0) {
    metaParts.push(t(state.locale, 'reportCountLabel', { count: link.reportCount }));
  }
  meta.textContent = metaParts.filter(Boolean).join(' · ');
  item.appendChild(meta);

  const row = doc.createElement('div');
  row.className = 'action-row';
  row.appendChild(createButtonElement(doc, {
    className: 'btn btn-secondary btn-copy',
    text: t(state.locale, 'copyBtn'),
    onClick: () => {
      copyLinkToClipboard(doc, win, link.url, 'toastCopied');
    },
  }));
  row.appendChild(createExternalLinkElement(doc, link.url, t(state.locale, 'openBtn'), 'btn btn-secondary btn-open'));

  if (!exhausted) {
    const reported = Boolean(link.reportedByMe);
    row.appendChild(createButtonElement(doc, {
      className: 'btn btn-secondary btn-report',
      text: reported ? t(state.locale, 'reportedBtn') : t(state.locale, 'reportBtn'),
      disabled: reported,
      onClick: () => {
        handleReportClick(link.urlHash, doc, win, store);
      },
    }));
  }

  item.appendChild(row);
  return item;
}

/**
 * Focus and scroll to the submit form (empty-pool CTA).
 */
function focusSubmitForm(doc, win) {
  let prefersReducedMotion = false;
  try {
    const mqWin = win && typeof win.matchMedia === 'function' ? win : globalThis;
    prefersReducedMotion =
      typeof mqWin.matchMedia === 'function' &&
      Boolean(mqWin.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    prefersReducedMotion = false;
  }
  const section = doc.getElementById('submit-section');
  if (section && typeof section.scrollIntoView === 'function') {
    try {
      section.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' });
    } catch {
      // Ignore scroll errors in minimal DOM environments.
    }
  }
  const input = doc.getElementById('invite-input');
  if (input && typeof input.focus === 'function') {
    try {
      input.focus();
    } catch {
      // Ignore focus errors.
    }
  }
}

/**
 * Render the active pool list with loading / empty / error views (items #8–#9).
 */
function renderPoolList(doc, win, activeLinks, store, ui = {}) {
  const slot = doc.getElementById('pool-list-slot');
  if (!slot) return;
  slot.replaceChildren();

  // Error / offline banner with retry button.
  if (ui.error || ui.offline) {
    const banner = doc.createElement('div');
    banner.id = 'pool-error-banner';
    banner.className = 'error-banner';
    banner.setAttribute('role', 'alert');

    const title = doc.createElement('p');
    title.className = 'error-banner-title';
    title.textContent = t(state.locale, 'poolErrorTitle');
    banner.appendChild(title);

    const desc = doc.createElement('p');
    desc.className = 'muted-text';
    desc.textContent = t(state.locale, 'poolErrorDesc');
    banner.appendChild(desc);

    banner.appendChild(createButtonElement(doc, {
      id: 'pool-retry-btn',
      className: 'btn btn-secondary',
      text: t(state.locale, 'retryBtn'),
      onClick: () => {
        attachPoolSubscription(doc, win, store, { resetState: true });
      },
    }));
    slot.appendChild(banner);
  }

  // Initial loading: never misreport as empty pool.
  if (ui.loading) {
    const loading = doc.createElement('p');
    loading.id = 'pool-list-placeholder';
    loading.className = 'muted-text pool-loading';
    loading.setAttribute('role', 'status');
    loading.textContent = t(state.locale, 'poolLoading');
    slot.appendChild(loading);
    return;
  }

  // Error before any snapshot: show banner only (no misleading empty guidance).
  if (!ui.loaded) {
    return;
  }

  // Friendly empty-pool guidance with CTA to the submit form.
  if (activeLinks.length === 0) {
    const empty = doc.createElement('div');
    empty.id = 'pool-empty-state';
    empty.className = 'empty-state';

    const title = doc.createElement('p');
    title.className = 'empty-state-title';
    title.textContent = t(state.locale, 'poolEmptyTitle');
    empty.appendChild(title);

    const desc = doc.createElement('p');
    desc.className = 'muted-text';
    desc.textContent = t(state.locale, 'poolEmptyDesc');
    empty.appendChild(desc);

    empty.appendChild(createButtonElement(doc, {
      id: 'pool-empty-cta',
      className: 'btn btn-primary',
      text: t(state.locale, 'heroCtaSubmit'),
      onClick: () => focusSubmitForm(doc, win),
    }));
    slot.appendChild(empty);
    return;
  }

  const countLabel = doc.createElement('p');
  countLabel.className = 'muted-text pool-count';
  countLabel.textContent = t(state.locale, 'poolCountLabel', { count: activeLinks.length });
  slot.appendChild(countLabel);

  const list = doc.createElement('ul');
  list.id = 'pool-list';
  list.className = 'pool-list';
  for (const link of activeLinks) {
    list.appendChild(createPoolCardElement(doc, win, link, store, false));
  }
  slot.appendChild(list);
}

/**
 * Render the collapsed exhausted section (keeps records visible, never deleted).
 */
function renderExhaustedList(doc, win, exhaustedLinks, store, loading = false) {
  const slot = doc.getElementById('exhausted-list-slot');
  if (!slot) return;
  slot.replaceChildren();

  const summary = doc.getElementById('exhausted-summary');
  if (summary) {
    summary.textContent = t(state.locale, 'exhaustedSectionTitle', { count: exhaustedLinks.length });
  }

  if (loading) {
    const placeholder = doc.createElement('p');
    placeholder.id = 'exhausted-list-placeholder';
    placeholder.className = 'muted-text pool-loading';
    placeholder.textContent = t(state.locale, 'poolLoading');
    slot.appendChild(placeholder);
    return;
  }

  if (exhaustedLinks.length === 0) {
    const placeholder = doc.createElement('p');
    placeholder.id = 'exhausted-list-placeholder';
    placeholder.className = 'muted-text';
    placeholder.textContent = t(state.locale, 'exhaustedEmpty');
    slot.appendChild(placeholder);
    return;
  }

  const tip = doc.createElement('p');
  tip.className = 'muted-text';
  tip.textContent = t(state.locale, 'exhaustedTip');
  slot.appendChild(tip);

  const list = doc.createElement('ul');
  list.className = 'pool-list pool-list-exhausted';
  for (const link of exhaustedLinks) {
    list.appendChild(createPoolCardElement(doc, win, link, store, true));
  }
  slot.appendChild(list);
}

/**
 * Render latest relay, active pool, exhausted list, Hero stats, and marquee from state.pool.links.
 *
 * @param {Document} [doc]
 * @param {Window} [win]
 * @param {object} [store]
 */
export function renderPoolSection(
  doc = globalThis.document,
  win = globalThis.window,
  store = state.pool.store ?? poolStore
) {
  if (!doc) return;
  const links = Array.isArray(state.pool.links) ? state.pool.links : [];
  const activeLinks = sortLinksNewestFirst(links.filter((link) => link && link.status === 'active'));
  const exhaustedLinks = sortLinksNewestFirst(links.filter((link) => link && link.status === 'exhausted'));
  const isLoading = Boolean(state.pool.loading && !state.pool.loaded && !state.pool.error);
  // While loading (e.g. after retry), do not show a stale previous "latest" link.
  const latest = isLoading ? null : (activeLinks[0] ?? null);

  renderLatestRelay(doc, win, latest, store, isLoading);
  renderPoolList(doc, win, activeLinks, store, {
    loading: isLoading,
    loaded: Boolean(state.pool.loaded),
    error: Boolean(state.pool.error),
    offline: Boolean(state.pool.isOffline),
  });
  renderExhaustedList(doc, win, exhaustedLinks, store, isLoading);

  updateHeroStats(
    {
      activeCount: isLoading ? null : activeLinks.length,
      todayCount: isLoading ? null : countLinksCreatedToday(links),
      statusMode: state.pool.statusMode,
    },
    doc
  );

  // Keep marquee in sync: show the latest active link when available.
  const marqueeItem = doc.getElementById('marquee-item-1');
  if (marqueeItem) {
    marqueeItem.textContent = latest
      ? `${t(state.locale, 'latestTitle')}：${latest.url}`
      : t(state.locale, 'marqueeItem1');
  }
}

function detachPoolSubscription() {
  if (typeof state.pool.unsubscribe === 'function') {
    try {
      state.pool.unsubscribe();
    } catch {
      // Ignore stale unsubscribe errors.
    }
  }
  state.pool.unsubscribe = null;
}

function detachNetworkListeners() {
  const prevWin = state.pool.win;
  if (prevWin && typeof prevWin.removeEventListener === 'function') {
    try {
      if (state.pool.onlineHandler) prevWin.removeEventListener('online', state.pool.onlineHandler);
      if (state.pool.offlineHandler) prevWin.removeEventListener('offline', state.pool.offlineHandler);
    } catch {
      // Ignore listener cleanup failures.
    }
  }
  state.pool.onlineHandler = null;
  state.pool.offlineHandler = null;
}

/**
 * Attach the poolStore subscription plus online/offline listeners.
 * Handles connecting -> live/preview, error, retry, and network recovery.
 */
function attachPoolSubscription(doc, win, store, { resetState = true } = {}) {
  detachPoolSubscription();
  detachNetworkListeners();
  state.pool.doc = doc;
  state.pool.win = win;
  state.pool.store = store;

  if (resetState) {
    state.pool.loaded = false;
    state.pool.loading = true;
    state.pool.error = null;
    state.pool.statusMode = 'connecting';
  }

  renderPoolSection(doc, win, store);

  if (!store || typeof store.subscribeLinks !== 'function') {
    state.pool.loading = false;
    state.pool.error = 'unavailable';
    state.pool.statusMode = 'error';
    updateHeroStats({ statusMode: 'error' }, doc);
    renderPoolSection(doc, win, store);
    return;
  }

  const handleError = () => {
    state.pool.loading = false;
    state.pool.error = 'subscribe';
    state.pool.statusMode = 'error';
    updateHeroStats({ statusMode: 'error' }, doc);
    renderPoolSection(doc, win, store);
  };

  try {
    const unsubscribe = store.subscribeLinks(
      (links) => {
        state.pool.links = Array.isArray(links) ? links : [];
        state.pool.loaded = true;
        state.pool.loading = false;
        state.pool.error = null;
        state.pool.isOffline = false;
        state.pool.statusMode = store.mode === 'live' ? 'live' : 'preview';
        renderPoolSection(doc, win, store);
      },
      handleError
    );
    state.pool.unsubscribe = typeof unsubscribe === 'function' ? unsubscribe : null;
  } catch {
    handleError();
  }

  const onOnline = () => {
    if (state.pool.isOffline || state.pool.error) {
      state.pool.isOffline = false;
      showToast(t(state.locale, 'networkRestored'), 'success', doc);
      attachPoolSubscription(doc, win, store, { resetState: true });
    }
  };
  const onOffline = () => {
    state.pool.isOffline = true;
    state.pool.statusMode = 'error';
    updateHeroStats({ statusMode: 'error' }, doc);
    renderPoolSection(doc, win, store);
  };
  state.pool.onlineHandler = onOnline;
  state.pool.offlineHandler = onOffline;
  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('online', onOnline);
    win.addEventListener('offline', onOffline);
  }
}

/**
 * Subscribe to poolStore updates and bind pool/latest/exhausted rendering.
 *
 * @param {Document} [doc]
 * @param {Window} [win]
 * @param {object} [store]
 */
export function initPoolSection(doc = globalThis.document, win = globalThis.window, store = poolStore) {
  if (!doc) return;
  attachPoolSubscription(doc, win, store, { resetState: true });

  // Refresh relative-time labels periodically.
  if (typeof globalThis.setInterval === 'function' && state.pool.tickTimerId === null) {
    state.pool.tickTimerId = globalThis.setInterval(() => {
      if (state.pool.doc && state.pool.links.length > 0) {
        renderPoolSection(state.pool.doc, state.pool.win ?? win, state.pool.store ?? store);
      }
    }, 30000);
  }
}

/**
 * Display a localized Toast notification using textContent only.
 *
 * @param {string} message
 * @param {'info' | 'success' | 'warning' | 'error'} [variant='info']
 * @param {Document} [doc]
 */
export function showToast(message, variant = 'info', doc = globalThis.document) {
  const region = doc?.getElementById('toast-region');
  if (!region || !message) return null;

  const toast = doc.createElement('div');
  toast.className = `toast is-${variant}`;
  toast.textContent = message;
  region.appendChild(toast);

  if (typeof globalThis.setTimeout === 'function') {
    globalThis.setTimeout(() => {
      toast.remove();
    }, TOAST_DURATION_MS);
  }
  return toast;
}

/**
 * Hide and clear the manual copy fallback panel.
 *
 * @param {Document} [doc]
 */
export function hideManualCopyFallback(doc = globalThis.document) {
  state.manualCopyValue = null;
  const panel = doc?.getElementById('manual-copy-panel');
  if (!panel) return;
  panel.replaceChildren();
  panel.hidden = true;
}

/**
 * Show a selectable readonly input fallback when Clipboard API is unavailable or denied.
 *
 * @param {string} text
 * @param {Document} [doc]
 */
export function showManualCopyFallback(text, doc = globalThis.document) {
  const panel = doc?.getElementById('manual-copy-panel');
  if (!panel) return null;

  state.manualCopyValue = String(text ?? '');
  panel.replaceChildren();

  const label = doc.createElement('label');
  label.className = 'manual-copy-label';
  label.textContent = t(state.locale, 'manualCopyLabel');

  const input = doc.createElement('input');
  input.type = 'text';
  input.readOnly = true;
  input.id = 'manual-copy-input';
  input.className = 'control manual-copy-input';
  input.value = state.manualCopyValue;
  label.setAttribute('for', input.id);

  const closeBtn = doc.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn btn-secondary';
  closeBtn.textContent = t(state.locale, 'manualCopyClose');
  closeBtn.addEventListener('click', () => hideManualCopyFallback(doc));

  const row = doc.createElement('div');
  row.className = 'manual-copy-row';
  row.appendChild(input);
  row.appendChild(closeBtn);

  panel.appendChild(label);
  panel.appendChild(row);
  panel.hidden = false;

  if (typeof input.focus === 'function') input.focus();
  if (typeof input.select === 'function') input.select();
  return panel;
}

/**
 * Copy text via Clipboard API; fall back to manual selection panel when unavailable or rejected.
 *
 * @param {string} text
 * @param {{ clipboard?: { writeText?: (value: string) => Promise<void> } | null, doc?: Document, successMessage?: string }} [options]
 * @returns {Promise<'copied' | 'fallback'>}
 */
export async function copyTextWithFallback(text, options = {}) {
  const clipboard =
    options.clipboard !== undefined ? options.clipboard : globalThis.navigator?.clipboard;
  const doc = options.doc !== undefined ? options.doc : globalThis.document;
  const successMessage = options.successMessage ?? t(state.locale, 'toastCopied');

  if (clipboard && typeof clipboard.writeText === 'function') {
    try {
      await clipboard.writeText(text);
      hideManualCopyFallback(doc);
      showToast(successMessage, 'success', doc);
      return 'copied';
    } catch {
      // Fall through to manual copy fallback.
    }
  }

  showManualCopyFallback(text, doc);
  showToast(t(state.locale, 'toastCopyFailed'), 'warning', doc);
  return 'fallback';
}

/**
 * Initialize header, locale switcher, share-page buttons, marquee, and hero stats.
 *
 * @param {Document} [doc]
 * @param {Window} [win]
 */
export function initApp(doc = globalThis.document, win = globalThis.window) {
  if (!doc) return;

  const initialLocale = detectLocale({
    search: win?.location?.search ?? '',
    storage: win?.localStorage,
    languages: win?.navigator?.languages,
  });

  const langSelect = doc.getElementById('lang-select');
  renderLanguageOptions(langSelect, initialLocale, doc);
  applyLocaleToDom(initialLocale, doc);

  if (langSelect) {
    langSelect.addEventListener('change', () => {
      const chosen = saveLocale(langSelect.value, win?.localStorage);
      applyLocaleToDom(chosen, doc);
    });
  }

  const handleSharePage = () => {
    const pageUrl = win?.location?.href ?? '';
    return copyTextWithFallback(pageUrl, {
      clipboard: win?.navigator?.clipboard,
      doc,
      successMessage: t(state.locale, 'sharePageCopied'),
    });
  };

  const shareHeaderBtn = doc.getElementById('share-page-btn');
  if (shareHeaderBtn) shareHeaderBtn.addEventListener('click', handleSharePage);

  const shareFooterBtn = doc.getElementById('footer-share-btn');
  if (shareFooterBtn) shareFooterBtn.addEventListener('click', handleSharePage);

  initSubmitSection(doc, win, poolStore);
  initPoolSection(doc, win, poolStore);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initApp(document, window), { once: true });
  } else {
    initApp(document, window);
  }
}
