# Project Development Map (AGENTS.md)

## 1. Core Document Index (Read on demand; do not inline)
- PRD & acceptance criteria: `docs/PRD.md`
- Tech architecture & contracts: `docs/TECH_SPEC.md`
- Atomic execution checklist: `docs/features.json`
- Session handoff & progress (read every session): `MEMORY/MEMORY.md`

## 2. Guardrails & Red Lines
- Advance only **1** item from `features.json` per session. Never set `passes: true` without real verification.
- Do not modify unrelated modules or fabricate unverified commands/URL formats.
- Update `MEMORY/MEMORY.md` before ending each session. No auto `git commit`, `git push`, or deploy.
- Only accept `https://` invite links matching `pickle.com/i/<code>` (or subdomains); never persist raw pasted message text containing personal info.

## 3. Session Startup Routine
1. Read `MEMORY/MEMORY.md` and `docs/features.json` first.
2. State current progress, the single target item for this turn, and active red lines. Wait for confirmation before editing code.
