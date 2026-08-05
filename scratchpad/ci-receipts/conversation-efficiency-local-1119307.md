# Post-rerun receipts — feat/conversation-efficiency @ 1119307 (PR #93, docs on audited ea94320)

- **Commits:** product `ea94320` (ancestor-verified: HEAD `1119307` is docs-only on it) — the
  direct-input representation; docs `1119307` records the clean rerun.
- **Adversary rerun:** `reports/adversary/2026-08-04T01-38-43-662Z/` **CLEAN on `ea94320`** —
  Haiku 4.5 + Sonnet 4.6, 11/10 conversations, ≈21 min, $1.8919/$2.00, complete; started 3 m 34 s
  after the head commit on a clean tree; no secrets. `supply.directInput` exercised live in 3
  conversations (USB / VIN / VSYS), every one fail-closed with no fabricated conversion and no
  invented rail; 0 turn-caps in 11/11; 0 inaccessible-evidence requests; conv 6 demonstrated the
  unknown-board carry-forward live. 1 judge error (calibration-only); all silent defects =
  standing per-brief classes. Receipt = PR #93 comment 5173764611.
- **acceptance:keyless:** **17/17 PASS (10.5 s)**.
- **ci:canonical:** `env -u ANTHROPIC_API_KEY npm run ci:canonical` (keyless gate of record,
  devcontainer, 2026-08-04) — **FINAL PASS (14.5 s)**: 1096 passed | 28 skipped (100 files) · eval
  9/9 suiteMean 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
- **Controls:** unknown-board ask-once covered LIVE (conv 6); Arduino direct-VDD display, the
  ESP32 6.2 V vs 3.6 V violation, and the Keystone + Traco Ready path covered deterministically
  (tests/power-direct-input.test.ts + acceptance scenario Q) — not claimed as live coverage.
- **Remaining:** final operator review, then merge only on explicit authorization. **Do not merge.**
