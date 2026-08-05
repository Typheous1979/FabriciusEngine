# Receipts — feat/conversational-preflight @ 3573e3a (PR #95, railVolts absence)

**NOT a clean final receipt.** Paid adversary rerun + four-path manual walkthrough owed.

## The `railVolts: 0` question — answered with evidence
**Case A: the zero was CANONICAL, not a serializer coercion.** `supply.railVolts` was a
schema-REQUIRED `number` (`required: ['railVolts','source']`, `railVolts: number`), so absence was
unrepresentable: `normalizeDirectInput` wrote `0` as a sentinel and the schema forced a number
through extraction → continuation → preflight → review → eligibility → diagnostics → replay. No
`|| 0`, `?? 0`, `Number(undefined)` or numeric schema default existed anywhere — the model itself
carried the sentinel. My earlier receipt line "railVolts = 0" was therefore accurate reporting of a
real defect, not a wording inaccuracy.

**Correction:** `railVolts` is optional (interface + ajv `required: ['source']`);
`normalizeDirectInput` **deletes** it. Consumers treat absence exactly as the legacy `0` meant —
unspecified: `candidateRails` adds no candidate; the unspecified-rail condition fires on
absent-or-zero (still suppressed for direct inputs); `checks/value.ts`, `checks/constraint.ts`,
`checks/audio-chain.ts` and `adversary/queue.ts` narrow explicitly instead of defaulting. Legacy
`0` shapes remain valid, so the frozen evals are unmoved (eval 9/9 1.000).

## Verified representation
| surface | evidence |
|---|---|
| canonical Requirements | `Object.hasOwn(req.supply,'railVolts') === false` for family-only, exact WROOM-32 and exact Uno R3; `validateRequirements` still valid; `JSON.stringify` has no `"railVolts"` |
| diagnostic event | `Object.hasOwn` false · regex over `events.jsonl` finds no `"railVolts"` |
| replay artifact | `Object.hasOwn` false · regex over the JSON finds no `"railVolts"` · replay reproduces the verdict |
| incompatibility | derives from source range vs exact VDD limits; no `rail-volts-unspecified`, no `rail-path-undescribed` |
| independent rail (E) | a separately requested 3.3 V rail SURVIVES the direct-input cleanup |
| conversion control (D) | Keystone + Traco untouched — still a conversion, `toVolts` 3.3 intact, Ready |

Tests assert **own-property absence**, never falsiness (`expect(x).toBe(0)` would have passed on the defect).

## Acceptance scenario mapping (24/24, unchanged total, no assertions weakened)
| behavior | scenario |
|---|---|
| directInput property absence / no invented rail | `q-arduino-direct`, `r-unknown-esp32`, `s-wroom-two-aa` |
| design incompatibility intercepted in Conversation | `u-preflight.spec.ts` **V** |
| review-request bypass blocked | `u-preflight.spec.ts` **U** (first turn withholds; unit suite covers the direct endpoint call) |
| Traco alias resolution + full Keystone→Traco→ESP32 Ready | `u-preflight.spec.ts` **X** (real handlers, browser-carried state) |
| catalog-resolvable immediate review | `u-preflight.spec.ts` **W**, `q-arduino-direct` |

## Gates
- `npm run acceptance:keyless` — **24/24 PASS (13.6 s)**
- `env -u ANTHROPIC_API_KEY npm run ci:canonical` — **PASS (14.5 s)**: 1205 passed | 28 skipped
  (107 files) · eval 9/9 suiteMean 1.000 · smoke 7/7 · properties 4/4 seed 20260705
- **0 locked-surface changes.**

## Owed
Attended paid adversary rerun on `3573e3a`, then the four-path manual browser walkthrough with
`FABRICIUS_DIAGNOSTICS=1`. #86 API-adversary gap stays open. **Do not merge.**
