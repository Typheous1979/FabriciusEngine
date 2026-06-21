# ADR-0007: LLM-judge configuration

> ⚠️ **DO NOT IMPLEMENT IN V1 — superseded by ADR-0013, retained as post-v1 reference only.**
> The LLM-judge tier is CUT from v1 (ADR-0013). The N=5 / temp-0.4 / variance config in the body below
> is **NOT live guidance** and must not be built into v1; it is kept solely as the architecture record
> for a future post-v1 appropriateness milestone.

Status: Accepted (2026-06-15); Superseded for v1 by ADR-0013.

## Context
A "temp 0 + N-sample voting" judge config is self-contradictory: at temperature 0 the samples are
identical, so voting is meaningless. We must pick a coherent configuration.

## Decision
Judge runs at **temp ≈ 0.4, N = 5 samples, aggregated by mean, with variance reported**. Judge model and
version are **pinned**. (Not temp 0 / N=1.)

Rationale: the variance estimate is needed as **ε** for M3 stall-detection (ADR-0009) and to characterize
near-threshold robustness. Reproducibility is mitigated by the pinned model+version and a stable 5-sample
mean.

## Consequences
- Higher judge cost than N=1; mitigated by running the full judge only nightly/on-demand, with the
  per-push smoke subset using the same config on fewer scenarios.
- Scores are not bit-reproducible, but the mean is stable; treat sub-ε differences as noise.
