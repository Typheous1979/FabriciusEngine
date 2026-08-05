# Receipts — feat/conversation-efficiency @ 4cc3782 (PR #93, absolute invariant + authorized locked edit)

- **Commit:** `4cc3782` on `c9a265e` — 5 files: `src/checks/constraint.ts`,
  `tests/exact-identity-invariant.test.ts`, **`evals/calibration/oled-golden__mismatch-rail.json`
  (authorized)**, PROGRESS.md, JOURNAL.md.

## Locked-file procedure (authorized, recorded)
| step | evidence |
|---|---|
| pre-state | `.claude/settings.json` sha256 `05503503a911a701abb1899fa67b17b2d9c82a82726a117242d6c9a0933246be`; fixture sha256 `f41356de668222900ca0c70ea3ff4a5b9c321fd0feef436d07bae13135c32c2e` |
| lift | ONLY `Edit(/evals/**)`, `Write(/evals/**)`, `MultiEdit(/evals/**)` removed (deny 32 → 29) |
| edit | one file, via the normal Edit tool |
| restore | settings.json copied back from backup **immediately** |
| verify | sha256 back to `05503503…` ✓ · 32 deny rules ✓ · all three `/evals/**` guards present ✓ · `git status .claude/` clean ✓ |
| other locked surfaces | CLAUDE.md, SPEC.md, ARCHITECTURE.md, ROADMAP.md, PROPERTIES.md, decisions/, .github/ — **0 changes** |

## The exact eval diff (complete)
```diff
   "requirements": {
     "projectType": "indicator-display",
     "mcu": {
-      "family": "esp32"
+      "family": "esp32",
+      "part": "ESP32-WROOM-32"
     },
```
Semantic effect: the fixture now declares the exact controller its own BOM already places.
**Unchanged:** mismatch voltage (rail 5 V), `label: bad`, `targetCheckId: constraint-supply-rail`,
`mutationOf: oled-golden`, netlist, expected verdicts, scoring, thresholds. **No other eval file
touched.** Detection restored through legitimate exact-part evidence:
`ESP32-WROOM-32: 3.3V vs rail(s) 5V` → **violated**.

## Behavior
- **Family-only (absolute):** controller supply is ALWAYS `unknown` — "Controller supply
  compatibility: unknown — the exact controller part is not known, so its required supply voltage
  cannot be verified" — for both a matching and a MISMATCHING declared rail (ESP32 @5 V → unknown;
  RP2040 @5 V → unknown), naming no fallback and citing no voltage; fallback visible in the BOM
  only; generation blocked.
- **Non-controller evidence intact:** DS18B20 3.3 V vs a 5 V rail → violated, controller line
  still unknown. `batt-golden__mismatch-rail` (family-only, untouched) still detected this way.
- **Exact-part controls:** WROOM-32 valid supply satisfied and direct-VDD violated; Pico modeled
  VSYS active; Arduino unmodeled input catalog-resolvable; Keystone + Traco Ready; directInput no
  derived rail; audio + conversation-efficiency unchanged.

## Gates
- `npm run acceptance:keyless` — **20/20 PASS (11.6 s)**
- `env -u ANTHROPIC_API_KEY npm run ci:canonical` — **PASS (14.4 s)**: 1126 passed | 28 skipped
  (102 files) · eval **9/9 suiteMean 1.000 gate=pass** · smoke 7/7 · properties 4/4 seed 20260705
- `tests/exact-identity-invariant.test.ts` — 18 passed; corrected calibration case verified
  directly via the mutant probe.

## Adversary
NOT rerun — confined to deterministic structural-check evidence, tests, and one authorized
calibration fixture; no prompts, extraction, interviewer behavior, identity resolution, recommender
logic, or power-chain assessment changed. Standing clean evidence:
`reports/adversary/2026-08-04T04-33-40-386Z/` on `36f67a1` (PR #93 comment 5174799228).

**Do not merge** — awaiting merge authorization.
