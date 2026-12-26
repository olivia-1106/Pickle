/**
 * Pickle Invite Relay Pool — App Entry Point
 * Item #4 (ui-header): header brand & 5-locale switcher, share-page copy button
 * with Toast + manual-copy fallback, Hero live stats cards, and marquee wiring.
 * Item #7 (ui-submit): live invite-link extraction preview, multi-link notice,
 * poolStore.submitLink wiring, duplicate/cooldown/invalid/error feedback, and
 * 60-second cooldown countdown on the submit button.
 *
 * Security invariant: all dynamic text is written via textContent / value only.
 * Never interpolate user input or URLs into innerHTML.
 * Raw pasted text is never stored or persisted; only normalized URL + urlHash live in memory.
 * Note: pool list / report UI belongs to docs/features.json items #8–#9.
 */

import {
  SUPPORTED_LOCALES,
  DEFAULT_LOCALE,
  LOCALE_LABELS,
  detectLocale,
  saveLocale,
  t,
  applyDocumentLocale,
} from './i18n.js';
import { parseInviteMessage } from './linkParser.js';
import { poolStore, COOLDOWN_MS } from './store.js';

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
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initApp(document, window), { once: true });
  } else {
    initApp(document, window);
  }
}
