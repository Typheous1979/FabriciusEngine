# Post-rerun receipts — feat/conversation-efficiency @ 9adb9b3 (PR #93, docs on audited 8b0c716)

- **Commits:** product `8b0c716` (ancestor-verified: HEAD `9adb9b3` is docs-only on it) — the
  deadlock correction; docs `9adb9b3` records the clean rerun.
- **Adversary rerun:** `reports/adversary/2026-08-04T00-20-16-974Z/` **CLEAN on `8b0c716`** —
  Haiku 4.5 + Sonnet 4.6, 11/10 conversations, ≈15 m 18 s, $1.4319/$2.00, stopReason complete;
  started 2 m 21 s after the head commit on a clean tree; no secrets. **Blocker cleared:** the
  failing gps-tracker (seed 20260705) went turn-capped/50 turns/7 evidence-requests →
  artifact/24 turns/0 evidence-requests; run-wide 0 turn-caps in 11/11 and 0 inaccessible-evidence
  requests. Ask-once proved live in conv 5 with safety blocking intact (4.8 V vs 3.6 V proven
  violated, connections withheld, refusal preserved). 1 judge error (calibration-only); all
  silent defects = standing ledger classes. Receipt = PR #93 comment 5173249616.
- **acceptance:keyless:** `env -u ANTHROPIC_API_KEY npm run acceptance:keyless` — **16/16 PASS
  (10.1 s)**.
- **ci:canonical:** `env -u ANTHROPIC_API_KEY npm run ci:canonical` (keyless gate of record,
  devcontainer, 2026-08-04) — **FINAL PASS (14.5 s)**: 1081 passed | 28 skipped (99 files) · eval
  9/9 suiteMean 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
- **Remaining:** final operator review, then merge only on explicit authorization. **Do not merge.**
