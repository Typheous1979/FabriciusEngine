# ADR-0009: M3 halt conditions — stall-detection separate from the cost ceiling
Status: Accepted (2026-06-15)

## Context
A recommender-iteration loop can thrash — burning tokens without improving scores. The dollar ceiling
alone would let it waste the entire budget before stopping.

## Decision
M3 has **two independent halt conditions**:
1. **Stall-detection:** N = 3 consecutive full-eval runs with **no progress** → halt and hand back.
   **ε (ADR-0013):** the recommender is pinned to temp 0 for eval runs, so eval scoring is fully
   deterministic — a no-progress iteration yields aggregate-score delta **exactly 0**. Scenario scores
   are binary {0, 1.0}, so the suite/archetype mean is quantized at `1/N_scenarios_in_archetype`;
   **ε = 0** (or a tiny guard strictly < `1/N_archetype`). (The old "judge noise floor (ADR-0007)"
   definition no longer applies — there is no judge and no jitter.) **Secondary signal (ADR-0013 §7):**
   because the binary score hides within-scenario progress (3 → 1 decided-violations = zero score
   delta = a **false stall**), "progress" means the aggregate score rises **OR** the suite's total
   decided-violation count falls. The pass/fail gate stays binary {0, 1.0}; the violation count is for
   stall-detection only.
2. **Dollar ceiling:** the per-unattended-run hard cost cap (ADR-0011).
Stall-detection MUST fire **before** the dollar ceiling, not instead of it.

## Consequences
- A plateaued loop stops early instead of draining the budget.
- Requires per-run eval-score history (recorded in JOURNAL.md).
- N is pinned; **ε = 0** under the deterministic temp-0 oracle (ADR-0013) — no calibration measurement
  needed.
