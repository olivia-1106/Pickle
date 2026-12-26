/**
 * Pickle Invite Relay Pool — App Entry Point
 * Item #4 (ui-header): header brand & 5-locale switcher, share-page copy button
 * with Toast + manual-copy fallback, Hero live stats cards, and marquee wiring.
 *
 * Security invariant: all dynamic text is written via textContent / value only.
 * Never interpolate user input or URLs into innerHTML.
 * Note: store/submit/pool logic belongs to docs/features.json items #5–#9.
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
  setText(doc, 'submit-btn', t(activeLocale, 'submitBtn'));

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
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initApp(document, window), { once: true });
  } else {
    initApp(document, window);
  }
}
