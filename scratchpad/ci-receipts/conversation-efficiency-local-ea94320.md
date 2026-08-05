# Acceptance + canonical receipts — feat/conversation-efficiency @ ea94320 (PR #93, direct-input representation)

**NOT a clean-adversary receipt.** This head changes extraction and power-safety representation;
the attended paid rerun is owed before any merge.

- **Commit:** `ea94320` "fix(power): direct source-to-input gets its own representation — no
  fabricated conversion or destination rail" — 11 files, +684/−10, on `9adb9b3`. Diff scope:
  `src/shared/models/requirements.ts` (additive `supply.directInput` + schema),
  `src/checks/power-chain.ts` (railless `assessDirectInput`, three ownership cases, blocker),
  `src/modules/conversation/conversation-module.ts` (`normalizeDirectInput` + prompt rules),
  `src/presentation/presentation-model.ts` + `requirements-review-screen.tsx` (direct-connection
  display), tests/fixtures. No `evals/`, CLAUDE.md, workflow, or policy surfaces.
- **acceptance:keyless:** **17/17 PASS (10.5 s)** — prior 16 unaltered + scenario Q (Arduino
  direct VDD: "4.8–6.2 V battery power → ARDUINO-UNO-R3 VDD (no regulator — as requested)", no
  "Claimed conversion", no `→ 5 V`, no onboard-regulator wording, catalog-resolvable blocker
  visible, Confirm disabled, POST /api/generate 409).
- **ci:canonical:** `env -u ANTHROPIC_API_KEY npm run ci:canonical` (keyless gate of record,
  devcontainer, 2026-08-04) — **FINAL PASS (14.4 s)**: 1096 passed | 28 skipped (100 files) · eval
  9/9 suiteMean 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
- **Controls verified:** ESP32-WROOM-32 direct VDD still 6.2 V vs 3.6 V design-incompatible; the
  holder + Traco regulator path still reads as a conversion and stays eligible; conversation
  efficiency ceilings, reaffirmation, refusal precedence, placeholder and inaccessible-evidence
  protections all green.
- **OWED (operator-attended, gating):** complete paid adversary rerun on `ea94320` confirming no
  turn-cap or inaccessible-evidence loop, no invented direct-input rails, no conversion fabricated
  from a direct connection, refusals binding, unknown exact parts still reaching Requirements
  Review, and modeled incompatibilities still fail-closed. **Do not merge.**
