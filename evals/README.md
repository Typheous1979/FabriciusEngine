# Evaluation Harness — scoring spec
_Part of the durable contract. The semantic-quality oracle (SPEC §5). Human-gated (CLAUDE.md)._

## What is scored
The eval scores the **recommender's artifacts** (`BillOfMaterials` + `Netlist`) produced from a
**frozen `Requirements` input** (ADR-0005). It does NOT score live multi-turn conversations. The
conversation module is tested separately by extracting `Requirements` from frozen transcripts.

## Scoring model — deterministic-first (ADR-0004)
A scenario's score decomposes into **orthogonal sub-checks**, maximizing the deterministic fraction:

**Deterministic (code, not judge):**
- Components are real & resolvable in the (fixture) catalog.
- Components satisfy stated `Requirements` constraints — result ∈ {satisfied, violated,
  **unknown(data-absent)**}; "unknown" is reported, not silently passed (Part specs are sparse — ADR-0006).
- Netlist passes deterministic graph rules (valid pin roles; no dangling power/GND; referenced
  components exist; etc.).
- BOM completeness (every netlist component appears in the BOM with a quantity).

**LLM-judge tier (minimized):** only for what cannot be checked mechanically (e.g., "is this the
*appropriate* sensor for the stated job?"), against rubric assertions each grounded in a **named
reference design** (datasheet / Adafruit / SparkFun). A rubric assertion with **no citation is a hard
failure of the harness**.

## Judge config (ADR-0007)
temp ≈ 0.4, **N = 5** samples, aggregate by **mean** and report **variance**. Judge model + version
pinned. The measured variance defines **ε** (the stall-detection noise floor — ADR-0009).

## Scenario sets — sized by ARCHETYPE COVERAGE, not a pooled count
- **golden / training** — the primary regression set; deterministic-heavy.
- **held-out generalization** — never used to tune; gates M3 via "within margin" (ADR-0008).
- **calibration** — for judge calibration; **MUST include deliberately-broken circuits as negative
  controls** to prove the judge *fails* bad designs, not just passes good ones.

## CI cadence
Smoke subset per push; full set nightly/on-demand (`npm run eval:smoke` / `npm run eval` /
`npm run eval:calibrate`).

## Thresholds (set during M2 calibration — intentionally unset until the score scale exists)
- Aggregate pass threshold: **TBD (M2).**
- Generalization margin X: **0.10 initial** (ADR-0008), revisit post-M2.
- Judge precision/recall targets on calibration incl. negatives: **TBD (M2).**

## Layout
- `scenarios/` — frozen `Requirements` inputs (golden + generalization).
- `rubrics/` — assertions + reference-design citations.
- `calibration/` — held-out judged set incl. negative controls.
