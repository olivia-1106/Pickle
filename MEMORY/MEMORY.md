# Project Handoff Memory (MEMORY/MEMORY.md)

## Status
- Stage 1 (Spec) & Stage 2 (Checklist) approved. Implementation not started (`0/10` passing).

## Confirmed Decisions & Specs (link only)
- Core specs: `docs/PRD.md`, `docs/TECH_SPEC.md`, `docs/features.json`
- Backend: Firebase Firestore + Anonymous Auth (with `localStorage` preview driver in `src/store.js` until real config is supplied).
- Invite link format locked: `pickle.com/i/<code>` (case-insensitive scheme, `www.` normalized, preserve invite code case, strip `#hash` & tracking params).
- Anti-abuse: 3 distinct reports -> `exhausted` (folded at bottom, not deleted); 60s submit cooldown; no raw pasted text persisted.
- Locales: `zh-CN`, `zh-HK` (colloquial Cantonese, default fallback), `en`, `ko`, `ja`.

## Open Items / Unverified
- Real Firebase project credentials (`firebaseConfig`) not yet created; keep `firebase-config.example.js` placeholder-only.
- Firestore rules emulator / live deployment verification pending after implementation.

## Exact Next Step
- Execute item #1 (index `0`, category `setup`) in `docs/features.json` only.

## Active Red Lines
- Advance **1** item per session; mark `passes: true` only with real verification output.
- Update this file before ending each session. Do not auto-commit, push, or deploy.
