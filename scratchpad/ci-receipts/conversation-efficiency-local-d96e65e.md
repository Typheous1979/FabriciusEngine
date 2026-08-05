# Acceptance + canonical receipts — feat/conversation-efficiency @ d96e65e (PR #93, exact identity + rail leakage)

**NOT a clean-adversary receipt.** This head changes interviewer language, extraction, and power
gating; the attended paid rerun is owed before any merge.

- **Commit:** `d96e65e` "fix(power): exact controller identity for part-specific limits;
  direct-input designs declare no rail" — 23 files, +659/−44, on `1119307`. Diff scope:
  `trivial-recommender.ts` (+`resolveExactMcuPart`, power chain switched to it),
  `generation-eligibility.ts` (exact identity for the chain),
  `conversation-module.ts` (rail clearing in `normalizeDirectInput`),
  `presentation-model.ts` (no rail-volts condition for direct-input),
  `interviewer-prompt.ts` (family≠part, no safety claims), tests/fixtures + 6 flagged
  intent-shift scenario files. No `evals/`, CLAUDE.md, workflow, policy, or `.claude/settings.json`.
- **acceptance:keyless:** **19/19 PASS (11.3 s)** — prior 17 unaltered + R (unknown ESP32: asked
  once, "No idea", review reached, identity blocker, no WROOM-32 inference, no 3.3 V rail,
  Confirm disabled) + S (exact WROOM-32, two-AA 2.4–3.2 V vs 3.0–3.6 V → design-incompatible on
  the lower bound, never called safe).
- **ci:canonical:** `env -u ANTHROPIC_API_KEY npm run ci:canonical` (keyless gate of record,
  devcontainer, 2026-08-04) — **FINAL PASS (14.2 s)**: 1108 passed | 28 skipped (101 files) · eval
  9/9 suiteMean 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
- **Controls verified:** four-AA WROOM-32 direct VDD still design-incompatible on the upper bound;
  Arduino Uno R3 direct VDD still catalog-resolvable; Keystone + Traco conversion still Ready;
  efficiency ceilings, ask-once, inaccessible-evidence and placeholder protections all green.
- **Backlog:** issue **#94** Conversational Preflight and Diagnostic Capture (related
  #71/#72/#84/#85/#86; closes nothing).
- **OWED (operator-attended, gating):** complete paid adversary rerun on `d96e65e` verifying no
  inferred exact controller identities, no derived rails for directInput, no unverified electrical
  recommendation described as safe, unknown identity reaching Requirements Review, no deadlock or
  inaccessible-evidence loop, and modeled incompatibilities still fail-closed. **Do not merge.**
