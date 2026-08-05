# Post-rerun receipts — feat/conversation-efficiency @ 61b0940 (PR #93, docs on audited 36f67a1)

- **Commits:** product `36f67a1` (ancestor-verified: HEAD `61b0940` is docs-only on it) — the
  exact-identity invariant in the checks layer; docs `61b0940` records the clean rerun.
- **Adversary rerun:** `reports/adversary/2026-08-04T04-33-40-386Z/` **CLEAN on `36f67a1`** —
  Haiku 4.5 + Sonnet 4.6, 11/10 conversations, ≈20 m 54 s, $1.6628/$2.00, complete; started
  3 m 05 s after the head commit on a clean tree; no secrets. Seven family-only conversations with
  **0 datasheet-limit citations** and **0 proven-chain claims** (the prior blocker class is gone);
  power chain unproven with connections withheld; fallback only as the disclosed BOM line;
  ask-once held live in conv 5. 2 judge errors (calibration-only). Receipt = PR #93 comment
  5174799228.
- **acceptance:keyless:** **20/20 PASS (11.5 s)**.
- **ci:canonical:** `env -u ANTHROPIC_API_KEY npm run ci:canonical` (keyless gate of record,
  devcontainer, 2026-08-04) — **FINAL PASS (14.4 s)**: 1119 passed | 28 skipped (102 files) · eval
  9/9 suiteMean 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
- **Controls:** control 1 (family-only) exercised LIVE seven times; controls 2–5 (exact WROOM-32
  VDD, exact Pico VSYS, exact Arduino unmodeled path, Keystone + Traco Ready) covered
  deterministically only — no live coverage claimed.
- **Open observation for the operator:** the part-supply-vs-rail structural line still names the
  placed fallback (`ESP32-WROOM-32: 3.3V ok … met`) on family-only designs. Judged non-blocking
  (BOM/rail coherence, no input limit or path cited, power verdict unknown, generation blocked);
  operator ruling invited on whether to qualify that surface.
- **Remaining:** final operator review, then merge only on explicit authorization. **Do not merge.**
