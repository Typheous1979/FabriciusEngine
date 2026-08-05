# Acceptance + canonical receipts — feat/conversation-efficiency @ c9a265e (PR #93, final blocker closed)

- **Commit:** `c9a265e` "fix(checks): part-supply-vs-rail obeys the exact-identity seam; a
  substitution can doubt but never prove" — 10 files, +234/−10, on `61b0940`.
  **Changed surfaces:** `src/checks/constraint.ts` (`constraintSupplyRail` + `placedControllerOf`)
  and tests/fixtures/acceptance only. No prompts, no extraction, no exact-identity resolver, no
  recommender logic, no power-chain assessment, no `evals/`, no CLAUDE.md, no workflow, no policy.
- **Family-only structural result:** `Controller supply compatibility: unknown — the exact
  controller part is not known, so its required supply voltage cannot be verified` — no fallback
  name, no `3.3V ok`/`5V ok`/`met`/`satisfied`, tentative selection visible only in the BOM,
  generation blocked. **Fail-closed asymmetry:** a mismatch the tentative controller exposes still
  reports `violated` (unnamed, qualified) — verified on both
  `evals/calibration/{batt,oled}-golden__mismatch-rail`, which would otherwise have stopped being
  detected while the top-line eval still read 9/9.
- **Exact-part controls:** ESP32-WROOM-32 → `3.3V ok` satisfied (and its VDD violation preserved);
  Pico → modeled VSYS evidence; Arduino with unmodeled input → catalog-resolvable; Keystone +
  Traco → Ready; directInput → no derived rail; family-only power chain → unchanged unknown.
- **acceptance:keyless:** **20/20 PASS (11.5 s)**; scenario T re-run standalone ✓ (386 ms).
- **ci:canonical:** `env -u ANTHROPIC_API_KEY npm run ci:canonical` (keyless gate of record,
  devcontainer, 2026-08-04) — **FINAL PASS (14.1 s)**: 1124 passed | 28 skipped (102 files) · eval
  **9/9 suiteMean 1.000 gate=pass** · smoke 7/7 · properties 4/4 seed 20260705.
- **Deterministic family-only replay recorded:** `{family:'esp32'} => unknown` vs
  `{family:'esp32', part:'ESP32-WROOM-32'} => satisfied`.
- **Paid adversary:** NOT rerun, per instruction — the change is confined to deterministic
  structural-check evidence and presentation. The standing clean adversary evidence is
  `reports/adversary/2026-08-04T04-33-40-386Z/` on `36f67a1` (PR #93 comment 5174799228).
- **Remaining:** merge authorization. **Do not merge.**
