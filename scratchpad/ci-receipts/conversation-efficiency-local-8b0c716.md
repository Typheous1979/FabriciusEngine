# Acceptance + canonical receipts — feat/conversation-efficiency @ 8b0c716 (PR #93, deadlock correction)

**NOT a clean-run receipt.** The adversary run on the prior head `aaa6ed5`
(`reports/adversary/2026-08-03T21-37-48-679Z/`) FOUND a regression (conv 1 turn-capped; 8 turns
demanding a product link/photo; first turn-cap in 12 runs). This receipt records the correction
and its deterministic evidence only — the paid rerun on THIS head is owed before any merge.

- **Commit:** `8b0c716` "fix(conversation): ask-once topic states + fail-closed
  inaccessible-evidence guard; unknown board blocks generation, never the interview" — 20 files,
  +775/−23, on `aaa6ed5`. Diff confined to conversation interpretation (decision-ledger, handlers,
  interviewer/judge prompts), the board-identity ownership split in power-chain, fixtures, tests.
  `evals/`, CLAUDE.md, workflows, policy untouched.
- **acceptance:keyless:** **16/16 PASS (10.1 s)** — prior 15 unaltered + scenario P (exact board
  asked once → "I don't know" → interview continues and finishes → review names the unresolved
  exact part with a manufacturer-and-model remediation → Confirm and generate disabled). Replay
  proves deterministic plumbing only; it cannot validate live-model behavior.
- **ci:canonical:** `env -u ANTHROPIC_API_KEY npm run ci:canonical` (keyless gate of record,
  devcontainer) — **FINAL PASS (14.2 s)**: 1081 passed | 28 skipped (99 files) · eval 9/9
  suiteMean 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
- **Efficiency ceilings:** simple-clock 3 q · battery-clock 4 q · alarm-tone-clock 4 q ·
  unknown-board-clock 3 q with exact-identity questions 1, inaccessible-evidence requests 0,
  repeats 0, reaches ready-for-review, gap visible.
- **OWED (operator-attended, gating):** complete paid adversary rerun on `8b0c716` confirming the
  gps-tracker scenario does not turn-cap, requests no inaccessible evidence, asks identity at most
  once, reaches an artifact or Requirements Review, and preserves deterministic safety blocking.
  **Do not append a clean receipt or merge until that rerun passes.**
