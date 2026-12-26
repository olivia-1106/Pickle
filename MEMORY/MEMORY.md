# Project Handoff Memory (MEMORY/MEMORY.md)

## Status
- Item #1 (`setup`) completed & verified (`1/10` passing in `docs/features.json`).
- Remaining items #2–#10 not started.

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

## Confirmed Decisions & Specs (link only)
- Core specs: `docs/PRD.md`, `docs/TECH_SPEC.md`, `docs/features.json`
- Backend: Firebase Firestore + Anonymous Auth (with `localStorage` preview driver in `src/store.js` until real config is supplied).
- Invite link format locked: `pickle.com/i/<code>` (case-insensitive scheme, `www.` normalized, preserve invite code case, strip `#hash` & tracking params).
- Anti-abuse: 3 distinct reports -> `exhausted` (folded at bottom, not deleted); 60s submit cooldown; no raw pasted text persisted.
- Locales: `zh-CN`, `zh-HK` (colloquial Cantonese, default fallback), `en`, `ko`, `ja`.

## Open Items / Unverified
- `webview_browser` cannot emulate `prefers-reduced-motion: reduce` or run `page.evaluate`; live reduced-motion runtime style check pending during item #4 (`ui-header`) / #10 (`qa`).
- `/favicon.ico` returned 404 in browser HUD (no JS runtime errors); consider adding an inline SVG favicon in a later UI pass.
- Real Firebase project credentials (`firebaseConfig`) not yet created; keep `firebase-config.example.js` placeholder-only.
- Firestore rules emulator / live deployment verification pending after implementation.

## Exact Next Step
- Execute item #2 (index `1`, category `core`: `src/linkParser.js`) in `docs/features.json` only, after user confirmation.

## Active Red Lines
- Advance **1** item per session; mark `passes: true` only with real verification output.
- Update this file before ending each session. Do not auto-commit, push, or deploy.
