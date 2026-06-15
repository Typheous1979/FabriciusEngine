# ADR-0008: Generalization gate — "within margin"
Status: Accepted (2026-06-15)

## Context
With a small golden set and an LLM maker, passing the golden set risks overfitting to those specific
scenarios. A held-out generalization set guards against this — but only if the gate accounts for the
golden-vs-generalization gap, not just the absolute generalization score.

## Decision
The generalization gate (used in M3/M5) is:
`generalization_score ≥ threshold` **AND** `(golden_score − generalization_score) ≤ X`.
**X = 0.10 (initial)**, to be revisited after M2 calibration once the score scale is real.

## Consequences
- A large golden-vs-generalization gap fails the gate even if generalization clears the threshold —
  catching overfitting.
- `threshold` and `X` are pinned during M2; update this ADR when they change.
