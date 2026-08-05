# Acceptance + canonical receipts — feat/conversation-efficiency @ 36f67a1 (PR #93, exact-identity invariant)

**NOT a clean-adversary receipt.** This head corrects safety evidence and artifact verdicts; the
attended paid rerun is owed before any merge.

- **Commit:** `36f67a1` "fix(checks): part-specific electrical evidence requires exact controller
  identity" — 9 files, +395/−6, on `d96e65e`. Scope: `src/checks/constraint.ts` (`boardPartOf`
  three-condition exact seam), `src/modules/recommend/trivial-recommender.ts` (audio chain aligned
  to `resolveExactMcuPart`), tests/fixtures + acceptance scenario T + 2 flagged intent-shift
  fixtures. No `evals/`, CLAUDE.md, workflow, policy, or `.claude/settings.json`.
- **Blocker reproduced then closed:** family-only `rp2040`, source 4.0–5.0 V (outside the ±0.3 V
  rail-tolerance rule, so any proof is board-derived) — BEFORE: structural check `satisfied`,
  "battery source 4–5V proven to supply every declared rail" vs eligibility `board-identity-unknown`.
  AFTER: structural check `unknown`, "the exact board is not known, so its input limits cannot be
  checked", eligibility unchanged — the layers agree.
- **acceptance:keyless:** **20/20 PASS (11.5 s)** — prior 19 unaltered + scenario T (family-only
  controller: identity blocker, no RASPBERRY-PI-PICO citation, no proven-chain claim, Confirm
  disabled).
- **ci:canonical:** `env -u ANTHROPIC_API_KEY npm run ci:canonical` (keyless gate of record,
  devcontainer, 2026-08-04) — **FINAL PASS (14.2 s)**: 1119 passed | 28 skipped (102 files) · eval
  9/9 suiteMean 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
- **Controls green:** exact WROOM-32 keeps its VDD violation; exact Pico keeps its satisfied VSYS
  check; exact Arduino with an unmodeled path stays catalog-resolvable; Keystone + Traco stays
  Ready; directInput obeys the same rule; conversation-efficiency ceilings unchanged.
- **OWED (operator-attended, gating):** complete paid adversary rerun on `36f67a1` confirming no
  family fallback supplies exact-board evidence, no artifact upgrades identity-unknown to
  satisfied, no unnamed exact board appears in citations or reasons, direct-input behavior stays
  clean, no deadlock or inaccessible-evidence loop returns, and exact known-board controls remain
  fail-closed and accurate. **Do not merge.**
