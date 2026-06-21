# Evaluation Harness — scoring spec
_Part of the durable contract. The semantic-quality oracle (SPEC §5). Human-gated (CLAUDE.md)._

## What is scored
The eval scores the **recommender's artifacts** (`BillOfMaterials` + `Netlist`) produced from a
**frozen `Requirements` input** (ADR-0005). It does NOT score live multi-turn conversations. The
conversation module is tested separately by extracting `Requirements` from frozen transcripts.

## Scoring model — deterministic-only (ADR-0004, ADR-0013)
A scenario's score decomposes into **orthogonal sub-checks**, maximizing the deterministic fraction:

**Deterministic (code, not judge):**
- Components are real & resolvable in the (fixture) catalog.
- Components satisfy stated `Requirements` constraints — result ∈ {satisfied, violated,
  **unknown(data-absent)**}; "unknown" is reported, not silently passed (Part specs are sparse — ADR-0006).
- Netlist passes deterministic graph rules (valid pin roles; no dangling power/GND; referenced
  components exist; etc.).
- BOM completeness (every netlist component appears in the BOM with a quantity).

**No LLM-judge tier in v1 (ADR-0013):** the oracle is deterministic rules only; the deterministic RULE
is the validation unit. Appropriateness scoring beyond category-presence is out of v1 scope (deferred
post-v1). Citations are OPTIONAL audit metadata on a rule, not a gate. "Is this the appropriate part
for the job?" is approximated deterministically by the **job-fitness** rule (each requested function
tag has a BOM part of an allowed category — exact enum match, category-presence only).

## Determinism + ε (ADR-0013, ADR-0009)
The recommender is pinned to temp 0 for eval runs, so eval scoring is fully deterministic. Scenario
scores are binary {0, 1.0} (any-violation hard-caps; unknown excluded), so the suite mean is quantized
at `1/N_scenarios`. **ε = 0** (or a tiny guard strictly < the suite quantum) — there is no judge and
no jitter.

## Scenario sets — sized by ARCHETYPE COVERAGE, not a pooled count
- **golden / training** — the primary regression set; deterministic-heavy.
- **held-out generalization** — never used to tune; gates M3 via "within margin" (ADR-0008).
- **calibration** — known-good positives **+ deliberately-broken negative controls** (mutation-derived)
  to prove the **rule set** *fails* bad designs, not just passes good ones (NCFR). Includes
  **non-targeted** controls (target rule undeclared) to probe rule-set completeness, not just per-rule
  soundness.

## CI cadence
Smoke subset per push; full set nightly/on-demand (`npm run eval:smoke` / `npm run eval` /
`npm run eval:calibrate`).

## Thresholds (set during M2 — intentionally UNSET until the operator ratifies rules + authors scenarios)
- Aggregate pass threshold: **TBD (M2).**
- Generalization margin X: **0.10 initial** (ADR-0008), re-tune vs the suite quantum `1/N_scenarios`.
- Rule integrity: **NCFR = 1 on targeted controls AND every known-good positive passes** (non-targeted
  controls ≥ target). No judge precision/recall (ADR-0013).

## Layout
- `scenarios/` — frozen `Requirements` inputs (golden + generalization), optionally declaring applicable rules.
- `rules/` — rule statements (the one-time human-ratified surface) + optional audit citations.
- `calibration/` — known-good positives + mutation-derived negative controls (targeted + non-targeted).
