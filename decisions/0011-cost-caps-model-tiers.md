# ADR-0011: Cost caps, stop conditions, and model tiers
Status: Accepted (2026-06-15)

## Context
There is no safety risk in this project; the one non-safety risk is **cost**. Autonomy must be bounded by
explicit budgets and sensible model-tier assignments.

## Decision
- **Three tracked budgets:** `loop-build`, `eval-harness`, `product-runtime`.
- **Per-increment cap:** ~30 turns OR ~300–500k tokens (whichever first); recalibrate to ~3× the measured
  median after the first few increments.
- **Per-unattended-run:** a hard **dollar ceiling**, derived from current per-token pricing of the maker
  model (record the figure in JOURNAL.md each run).
- **Model tiers:** maker on a cheaper model (Sonnet/Haiku); the strongest model reserved for planning and
  the verifier/judge.
- On ANY cap or stall (ADR-0009): stop, checkpoint to PROGRESS.md/JOURNAL.md, hand back. Never silently continue.

## Consequences
- Predictable spend; cheap-maker / strong-judge split.
- These caps live in CLAUDE.md; changing them is a HARD-GATE (human only).
