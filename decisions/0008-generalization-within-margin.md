# ADR-0008: Generalization gate — "within margin"
Status: Accepted (2026-06-15)

## Context
With a small golden set and an LLM maker, passing the golden set risks overfitting to those specific
scenarios. A held-out generalization set guards against this — but only if the gate accounts for the
golden-vs-generalization gap, not just the absolute generalization score.

## Decision
The generalization gate (used in M3/M5) is:
`generalization_score ≥ threshold` **AND** `(golden_score − generalization_score) ≤ X`.
**X = 0.10 (initial)**, to be re-tuned after the first M3 runs. Note (ADR-0013): scenario scores are
binary {0, 1.0} (any-violation hard-caps; unknown excluded), so the suite/archetype mean is
**quantized at `1/N_scenarios_in_archetype`** — re-tune X against that quantum, not a rule count.

## Consequences
- A large golden-vs-generalization gap fails the gate even if generalization clears the threshold —
  catching overfitting.
- `threshold` and `X` are pinned during M2; update this ADR when they change.
