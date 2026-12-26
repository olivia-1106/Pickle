# Project Handoff Memory (MEMORY/MEMORY.md)

## Status
- Items #1 (`setup`) through #10 (`qa`) completed & verified (`10/10` passing in `docs/features.json`).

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

- **Item #6 (`security`: `firestore.rules`, `firebase-config.example.js`) — `passes: true`**
  - Created `firestore.rules` (rules v2) per `docs/TECH_SPEC.md` §5: `links/{urlHash}` public read; create requires signed-in auth, 7-field whitelist (`url, host, createdAt, dayKey, reportCount, status, lastReportedAt`), `url` regex, host/dayKey patterns, `reportCount == 0`, `status == 'active'`, `createdAt == request.time`, `lastReportedAt == null`, and `submitLogs/{uid}` missing or `lastSubmittedAt + 60000ms <= request.time`; update only with `affectedKeys().hasOnly(['reportCount','status','lastReportedAt'])`, `reportCount == resource.data.reportCount + 1`, `<= 3`, status `exhausted` only at 3, `lastReportedAt == request.time`, and `reports/{uid}` absent before + `existsAfter`; delete denied. `reports/{uid}` owner-only read/create (`createdAt == request.time`, parent link exists), update/delete denied. `submitLogs/{uid}` owner-only read/create/update with `lastSubmittedAt == request.time`, delete denied.
  - Created `firebase-config.example.js`: placeholder structure + switch instructions (`window.__PICKLE_FIREBASE_CONFIG__`, copy to gitignored `firebase-config.js`, enable Anonymous Auth, deploy rules, inject SDK loader).
  - Verification (Node, exit 0): rules URL regex literal equals spec `^https://([a-z0-9-]+\\.)*pickle\\.com/i/[A-Za-z0-9_-]{1,64}(\\?.*)?$`; after rules string unescape, 4 valid URLs accepted and 8 invalid URL cases rejected; all required guards present; `reports`/`submitLogs` delete rules are `false`; `docs/features.json` valid JSON with `security` passes `true`; `node --check firebase-config.example.js` OK and no `AIza...`-style key present. Firebase CLI/emulator not available in VM, so rules were not compiled/run in the emulator.

- **Item #7 (`ui-submit`: `src/main.js`, `styles.css`) — `passes: true`**
  - Bound `#submit-form` / `#invite-input` in `initSubmitSection` (called from `initApp`): live parse via `parseInviteMessage`; previews only normalized `https://pickle.com/i/<code>`; multi-link notice uses `submitMultiNotice` with total count + first link; raw pasted text is never stored in state or persisted.
  - Wired `poolStore.submitLink(url, urlHash)`: success clears textarea, shows `submitSuccess` + Toast, and starts a 60s cooldown countdown on `#submit-btn` (disabled + `submitCooldown` with seconds); duplicate shows `submitErrorDuplicate` without touching cooldown; cooldown error shows `submitErrorCooldown` with remaining seconds and resumes countdown; invalid/empty/generic errors mapped; `submitting` flag disables button + `aria-busy` and blocks double clicks; restores active cooldown from `store.getCooldownState()` on init.
  - `applyLocaleToDom` re-renders `#submit-btn` and `#submit-feedback` live on locale change. Zero `innerHTML`/`insertAdjacentHTML` usage (checked by regex).
  - Node verification (`node --check src/main.js` + mock DOM harness, all passed): live parse privacy (name/phone absent), success reset + countdown + re-enable, multi-link notice (`偵測到 2 條有效連結…`), invalid/empty blocked, duplicate without cooldown reset, 42s cooldown error + en/ja/zh-HK re-render, in-flight double-click guard, generic error, real `poolStore` preview submit (`冷卻中（60 秒）`, raw phone not persisted), `initApp` locale sync. No item #8/#9 pool/report logic added.

- **Item #8 (`ui-pool`: `src/main.js`, `src/i18n.js` +new `openBtn`, `styles.css`) — `passes: true`**
  - `initPoolSection` subscribes `poolStore.subscribeLinks` (called from `initApp`), stores latest snapshot in `state.pool.links`, syncs Hero stats (`active` count, local-day `today` count, `live`/`preview`/`error` lamp) and marquee item 1 (`latestTitle：url`).
  - Latest relay: newest `active` link with relative time (`formatRelativeTime`), copy + copy-and-open (`win.open(..., '_blank', 'noopener,noreferrer')`) via `copyTextWithFallback`; buttons disabled when empty.
  - Active pool: cards with URL, relative time, report count, copy button, safe `<a target="_blank" rel="noopener noreferrer">` open link, and report button (disabled + `reportedBtn` when `reportedByMe`).
  - Exhausted section (`<details>` stays closed): records with `exhaustedBadge` + count, summary `exhaustedSectionTitle`, never deleted.
  - Report button calls `poolStore.reportInvalid(urlHash)`; toasts for success, `already_reported`, exhausted, and error; UI updates through the realtime subscription.
  - `applyLocaleToDom` re-renders latest/pool/exhausted/hero/marquee live across all 5 locales. Zero `innerHTML` (regex-checked).
  - Node verification (`node --check src/main.js src/i18n.js` + mock DOM harness, all passed): i18n parity 80 keys × 5 locales; empty snapshot placeholders + live lamp; populated snapshot (latest, hero 2/2, marquee, safe anchors ×3, copy/open, report -> exhausted + latest fallback, summary counts); `already_reported` toast + preview lamp; en/ja/ko/zh-CN/zh-HK button/summary/meta re-render; `initApp` with real `poolStore` preview driver. Item #9 empty/error/retry state views not implemented.

- **Item #9 (`ui-states`: `src/main.js`, `src/i18n.js` +`networkRestored`, `styles.css`) — `passes: true`**
  - Loading: `state.pool` tracks `loading`/`loaded`/`error`/`isOffline`; before the first snapshot the pool, latest relay and exhausted slots show `poolLoading` (never empty state), Hero stats show `—`, and the status lamp is `connecting`.
  - Empty: once loaded with no active links, shows `#pool-empty-state` (`poolEmptyTitle` + `poolEmptyDesc`) with `#pool-empty-cta` (`heroCtaSubmit`) that scrolls to/focuses the submit form.
  - Error/offline: subscribe error or `offline` event shows `#pool-error-banner` (`poolErrorTitle` + `poolErrorDesc`) with `#pool-retry-btn` (`retryBtn`) that re-subscribes; `online` event shows `networkRestored` Toast and auto re-subscribes; status lamp reflects connecting/live/preview/error.
  - Added `networkRestored` to all 5 locales (81 keys, identical key sets, no empty strings). Zero `innerHTML` (regex-checked).
  - Node verification (`node --check src/main.js src/i18n.js` + mock DOM harness, all passed): loading-before-snapshot, empty-state + CTA focus/scroll, error banner + retry resubscribe, offline banner + online notice + reconnect, en/ja/ko locale re-render, `initApp` with real `poolStore` preview empty state.

## Stage 4 Independent Review & Fixes (item #10 `qa`)
- Read-only Stage 4 review against PRD/TECH_SPEC/features.json; Node suite (`node --check` all modules + 493 checks) covered linkParser boundaries, i18n 81 keys × 5 locales, store atomic dedupe/cooldown/report threshold, firestore.rules regex/permission static checks, and zero `innerHTML` sink scan.
- Fixes applied from review (no unrelated logic changed):
  - `src/store.js` preview `reportInvalid`: rejects when `status === 'exhausted'` or `reportCount >= 3` (`error: 'exhausted'`, no increment past 3), aligned with `firestore.rules` update guard.
  - `src/store.js` live `hydrateFirestoreDoc`: re-validates `url` via `validateAndNormalizeUrl`; invalid records return `null` and are filtered out of snapshots (defense-in-depth for `href`/`window.open`).
  - `src/store.js` live `reportInvalid`: updates the cached `lastDocsSnapshot` entry before `emitSnapshot()` so subscribers see the new `reportCount` immediately (no stale replay).
  - `src/main.js` `renderPoolSection`: during loading/retry (`isLoading`), `latest` is `null` so stale "最新一棒" is not shown.
  - `src/i18n.js` `formatRelativeTime`: 23.5–24h rounds to day ("yesterday"/"1 day ago") instead of "24 hours ago".
  - `src/main.js` `focusSubmitForm`: uses `behavior: 'auto'` when `matchMedia('(prefers-reduced-motion: reduce)').matches`, else `'smooth'`.
  - `firebase-config.example.js`: replaced `"AIza..."` example comment with "Firebase Web API Key" to avoid secret-scanner false positives.
  - `index.html`: added inline SVG data-URI favicon (removes `/favicon.ico` 404).
  - `docs/features.json`: item #10 (`qa`) `passes: true`.
- Post-fix Node verification re-run: syntax checks pass; full suite 493/493 pass (including previously failing preview report-on-exhausted check), plus added checks for 23.75h relative-time boundary, invalid-URL doc drop, live snapshot cache refresh, reduced-motion scroll path, and features.json `10/10`.
- Still NOT covered by static/Node checks (see Pending Verification below): actual Firebase CLI/emulator rules compile/run, real-browser 375px/1280px rendering, clipboard fallback, and runtime `prefers-reduced-motion` effects.

## Confirmed Decisions & Specs (link only)
- Core specs: `docs/PRD.md`, `docs/TECH_SPEC.md`, `docs/features.json`
- Backend: Firebase Firestore + Anonymous Auth (with `localStorage` preview driver in `src/store.js` until real config is supplied).
- Invite link format locked: `pickle.com/i/<code>` (case-insensitive scheme, `www.` normalized, preserve invite code case, strip `#hash` & tracking params).
- Anti-abuse: 3 distinct reports -> `exhausted` (folded at bottom, not deleted); 60s submit cooldown; no raw pasted text persisted.
- Locales: `zh-CN`, `zh-HK` (colloquial Cantonese, default fallback), `en`, `ko`, `ja`.

## Open Items / Unverified (Pending Verification)
- **Firebase CLI / Firestore Emulator**: `firebase` CLI/emulator not installed in VM. `firestore.rules` was only statically checked (regex, field whitelist, permission boundaries); still need runtime confirmation that `hasSubmitCooldownClear` (`firestore.rules:41-44`, `!exists(...) || get(...)....toMillis()` short-circuit/typing) works on first submit, that transaction `reports/{uid}` create + `links` update passes `existsAfter`, and that unauthenticated / forged `createdAt` / non-zero `reportCount` / skipped increment / delete are denied.
- **Real browser rendering**: 375px mobile and 1280px desktop no horizontal overflow, ≥44px touch targets, CJK font stacks per `html[lang]`, dark-mode and keyboard focus walkthrough were not executed in a real browser here.
- **Clipboard fallback**: real-browser denied-permission (`navigator.clipboard.writeText` rejection) manual-copy panel focus/select behavior unverified in this environment.
- **`prefers-reduced-motion` runtime**: CSS rules (marquee/status-dot/toast) and JS smooth-scroll branch exist, but actual runtime behavior under the emulated OS setting was not observed in a real browser.
- Real Firebase project credentials (`firebaseConfig`) not yet created; keep `firebase-config.example.js` placeholder-only and deploy `firestore.rules` after a project exists.
- `/favicon.ico` 404 addressed via inline SVG favicon in `index.html`; browser HUD re-check pending.

## Exact Next Step
- Fill real `firebase-config.js` + SDK loader, deploy `firestore.rules`, and run the Pending Verification items above on real infrastructure/browser.

## Active Red Lines
- Advance **1** item per session; mark `passes: true` only with real verification output.
- Update this file before ending each session. Do not auto-commit, push, or deploy.

## 2026-12-26 Repository Facade
- Added `README.md` with the product overview, five-locale summary, privacy/safety notes, Firebase setup outline, and an explicit preview-mode warning.
- Set the GitHub repository description, homepage, and topics for discoverability.
- The public GitHub Pages build remains in `localStorage` preview mode; submissions are not shared between visitors until Firebase live sync is configured and verified.
- No open-source license has been selected yet.


## 2026-12-26 Firebase Live Integration
- Created Firebase project `pickle-invite-relay` on the Spark plan with no billing account or payment method; Analytics disabled.
- Registered Web app `Pickle Invite Relay Pool`; enabled Anonymous Authentication; authorized `olivia-1106.github.io`.
- Created the default Cloud Firestore database in Native/Standard, production/locked mode, `asia-east2` (Hong Kong).
- Wired `src/firebaseConfig.js` and the pinned CDN loader in `src/firebaseLoader.js`; hardened Firestore rules so link creation requires a SHA-256-shaped document ID and a same-transaction cooldown-log write.
- End-to-end live test on 2026-12-26: submitted a clearly labelled test invite through GitHub Pages, saw `Live updates`, 60-second cooldown, one report, persistence after reload, and the same link/report count from a separate browser context. Test data is removed from Firestore after verification.
- Live driver now persists reported-link hashes and the last submit timestamp in browser storage so reported/cooldown button states survive reload; Firestore rules remain authoritative.
