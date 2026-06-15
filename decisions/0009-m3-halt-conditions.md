# ADR-0009: M3 halt conditions — stall-detection separate from the cost ceiling
Status: Accepted (2026-06-15)

## Context
A recommender-iteration loop can thrash — burning tokens without improving scores. The dollar ceiling
alone would let it waste the entire budget before stopping.

## Decision
M3 has **two independent halt conditions**:
1. **Stall-detection:** N = 3 consecutive full-eval runs with aggregate-score gain ≤ ε (ε = the judge
   noise floor measured in calibration, ADR-0007) → halt and hand back.
2. **Dollar ceiling:** the per-unattended-run hard cost cap (ADR-0011).
Stall-detection MUST fire **before** the dollar ceiling, not instead of it.

## Consequences
- A plateaued loop stops early instead of draining the budget.
- Requires per-run eval-score history (recorded in JOURNAL.md).
- N and ε are pinned/measured during M2.
