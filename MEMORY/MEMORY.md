# Project Handoff Memory (MEMORY/MEMORY.md)

## Status
- Items #1 (`setup`), #2 (`core`), #3 (`i18n`), #4 (`ui-header`) & #5 (`data`) completed & verified (`5/10` passing in `docs/features.json`).
- Remaining items #6–#10 not started.

## Completed Items & Verification Evidence
- **Item #1 (`setup`) — `passes: true`**
  - Files created: `index.html`, `styles.css`, `src/main.js`, `src/linkParser.js`, `src/i18n.js`, `src/store.js` (minimal ES module placeholders only; no logic from items #2–#9).
  - Kept `AGENTS.md` unchanged (`1007` bytes < 1.5 KB).
  - Browser verification (`http://127.0.0.1:4173/`, HTTP 200):
    - `html[lang]` is `"zh-HK"`.
    - `375x812` mobile: `html`/`body` width `360px` (15px vertical scrollbar), 0/74 visible non-marquee elements overflowed; `#marquee-bar` clipped `#marquee-track`; all 9 controls (`.btn`, `.lang-select`, `#exhausted-summary`) measured `height = 44px`.
    - `1280x800` desktop: `html`/`body` width `1265px` (15px vertical scrollbar), 0/74 visible non-marquee elements overflowed; all 9 controls measured `height = 44px`.
    - `#marquee-track` default animation confirmed running (`x = -182.07px` mobile / `-229.75px` desktop inside clipped bar).
  - Stylesheet check (`styles.css`): `html[lang="zh-HK"]`, `zh-CN`, `en`, `ko`, `ja` font-family stacks and `@media (prefers-reduced-motion: reduce)` rule disabling `.marquee-track` animation (`animation: none`) confirmed present.
- **Item #2 (`core`: `src/linkParser.js`) — `passes: true`**
  - Implemented `trimTrailingPunctuation`, `validateAndNormalizeUrl`, `extractInviteLinks`, `computeUrlHash` (Web Crypto `SHA-256`), and `parseInviteMessage` in `src/linkParser.js` per `docs/TECH_SPEC.md` §3.
  - Privacy guardrail: returned objects never expose raw pasted text or raw rejected candidate tokens.
  - Node verification (`v22.23.5`, ESM via `node --input-type=module`): **10/10** core test suites + **8/8** extra boundary checks passed:
    - Mixed ZH/EN/JA/KO text extracts `Https://pickle.com/i/AbC_123` -> `https://pickle.com/i/AbC_123` preserving code case; scheme-less `pickle.com/i/AbC_123`, `http://` upgrade, and CJK/JA/KO prose glued directly to URLs all pass.
    - `WWW.PICKLE.COM:443` normalized to `pickle.com`; valid subdomains (e.g. `invite.pickle.com`) preserved; `:443` removed.
    - Multi-language trailing punctuation (`.,;:!?)]}。，！？）」】、`) trimmed cleanly.
    - Tracking params (`utm_*` case-insensitive, `fbclid`, `gclid`) and `#hash` removed; remaining params sorted deterministically by `(key, value)`.
    - Rejected all 23 invalid cases (`evil-pickle.com/i/abc`, `pickle.com.evil.com/i/abc`, `https://evil.com/pickle.com/i/abc`, `evil.com/pickle.com/i/abc`, `javascript:alert(1)`, `javascript:pickle.com/i/abc`, `data:`, `ftp://`, `https://pickle.com/`, `https://pickle.com/about`, `https://pickle.com/i/`, `/i/abc/extra`, `:8443`, `user:pass@`, `test@pickle.com`, 65-char code, `bad!char`, `-sub.pickle.com`, `pickle.com.`, uppercase `/I/`).
    - XSS payload `<script>alert(1)</script>` ignored while extracting valid link; multiple valid links return first link and unique total count (`3`).
    - SHA-256 `urlHash` matches `node:crypto` across trailing slash, `#hash`, tracking params, `www.`, scheme-less, and case-insensitive scheme variants; preserves case sensitivity (`AbC_123` ≠ `abc_123`).
- **Item #3 (`i18n`: `src/i18n.js`) — `passes: true`**
  - Implemented `SUPPORTED_LOCALES`, `DEFAULT_LOCALE`, `LANG_STORAGE_KEY`, `LOCALE_LABELS`, `MESSAGES`, `normalizeLocale`, `getStoredLocale`, `saveLocale`, `detectLocale`, `t`, `formatRelativeTime`, and `applyDocumentLocale` per `docs/PRD.md` §4.5 and `docs/TECH_SPEC.md` §6.
  - Node verification (`node --input-type=module`, exit 0):
    - **Dictionary**: 5 locales (`zh-HK`, `zh-CN`, `en`, `ko`, `ja`) × **79** identical keys, 0 empty/whitespace-only strings.
    - **Detection priority**: `?lang=ja` > `localStorage` > `navigator.languages` (`zh-TW`/`zh-Hant`/`zh-Hant-TW`/`yue-HK`/`zh-MO` → `zh-HK`; `zh-SG`/`zh` → `zh-CN`; `fr-FR` → `zh-HK` fallback); storage errors handled gracefully.
    - **Relative time**: `zh-HK` (`啱啱` / `5 分鐘前` / `3 個鐘前` / `尋日` / `前日` / `上個禮拜`), `zh-CN` (`刚刚` / `5分钟前` / `3小时前` / `昨天`), `en` (`just now` / `5 minutes ago` / `3 hours ago` / `yesterday`), `ko` (`방금` / `5분 전` / `3시간 전` / `어제`), `ja` (`たった今` / `5 分前` / `3 時間前` / `昨日`); Firestore `{ toDate }` / `{ seconds }`, invalid inputs, `t()` interpolation, and `applyDocumentLocale` verified.
- **Item #4 (`ui-header`: `index.html`, `styles.css`, `src/main.js`) — `passes: true`**
  - Wired header brand, 5-locale `<select>` (`localStorage` persisted, syncing `html[lang]`, `document.title`, header/hero/stats/marquee/static sections), Hero live stats cards with pulsing status dot (`.status-dot`, `.is-live/.is-preview/.is-connecting/.is-error`), marquee, share-page copy buttons (header & footer), localized Toast, and manual-copy fallback panel (`#manual-copy-panel`).
  - No `store`/submit logic from items #5–#9 added. Zero `innerHTML` / `insertAdjacentHTML` usage; all dynamic text written via `textContent` / `.value`.
  - Verification (`node --check` + Node mock DOM harness, exit 0): syntax clean for `src/main.js` & `src/i18n.js`; all 5 locales sync DOM & `localStorage`; `updateHeroStats` updates counts & status lamp; Clipboard API success shows localized Toast; rejected clipboard opens selectable manual-copy fallback; `styles.css` disables `.marquee-track`, `.status-dot`, and `.toast` animations under `@media (prefers-reduced-motion: reduce)`.
- **Item #5 (`data`: `src/store.js`) — `passes: true`**
  - Implemented unified `poolStore` adapter (`STORE_CONSTANTS`, `toTimestampLike`, `hasValidFirebaseConfig`, `createPreviewDriver`, `createFirebaseDriver`, `createPoolStore`, default `poolStore`) exposing `subscribeLinks` (latest 100, `createdAt desc`), `submitLink(normalizedUrl, urlHash)`, and `reportInvalid(urlHash)` plus preview helpers (`getCooldownState`, `getDeviceId`, `setDeviceId`, `resetPreviewData`).
  - Validates canonical URLs via `validateAndNormalizeUrl` and 64-char lowercase hex `urlHash`; persists only whitelisted link schema fields; uses null-prototype maps & `Object.defineProperty` to safely handle `__proto__`/`constructor` device IDs (fixed a `__proto__` drop caught during Node verification).
  - Node verification (`node --check src/store.js` + Node ESM tests, exit 0): all **9/9** suites passed (auto-fallback for missing/placeholder config or missing SDK; atomic `duplicate` check without overwrite; 60s `cooldown` boundaries + `remainingSeconds`; single report/device + 3 distinct reports → `exhausted` retained; 100-link cap with dedup retained for older hashes; corrupted JSON & quota errors; cross-tab `storage` listener lifecycle; mocked Firebase Firestore + Anonymous Auth transaction driver).
  - No real Firebase credentials or unverified CDN URLs hardcoded (`firebaseModules` / `firebaseLoader` are injectable).

## Confirmed Decisions & Specs (link only)
- Core specs: `docs/PRD.md`, `docs/TECH_SPEC.md`, `docs/features.json`
- Backend: Firebase Firestore + Anonymous Auth (with `localStorage` preview driver in `src/store.js` until real config is supplied).
- Invite link format locked: `pickle.com/i/<code>` (case-insensitive scheme, `www.` normalized, preserve invite code case, strip `#hash` & tracking params).
- Anti-abuse: 3 distinct reports -> `exhausted` (folded at bottom, not deleted); 60s submit cooldown; no raw pasted text persisted.
- Locales: `zh-CN`, `zh-HK` (colloquial Cantonese, default fallback), `en`, `ko`, `ja`.

## Open Items / Unverified
- `webview_browser` cannot emulate `prefers-reduced-motion: reduce` or run `page.evaluate`; live reduced-motion runtime style check pending during item #10 (`qa`).
- `/favicon.ico` returned 404 in browser HUD (no JS runtime errors); consider adding an inline SVG favicon in a later UI pass.
- Real Firebase project credentials (`firebaseConfig`) not yet created; keep `firebase-config.example.js` placeholder-only.
- Firestore rules emulator / live deployment verification pending after implementation.

## Exact Next Step
- Execute item #6 (index `5`, category `security`: `firestore.rules` & `firebase-config.example.js`) in `docs/features.json` only, after user confirmation.

## Active Red Lines
- Advance **1** item per session; mark `passes: true` only with real verification output.
- Update this file before ending each session. Do not auto-commit, push, or deploy.
