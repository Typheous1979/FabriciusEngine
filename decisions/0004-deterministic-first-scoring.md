# ADR-0004: Deterministic-first scoring; minimize the LLM-judge tier
Status: Accepted (2026-06-15)

## Context
LLM-as-judge is noisy and shares blind spots with the LLM maker (circularity). Over-reliance on holistic
judgment is the project's top risk, especially since the operator is not an electronics expert.

## Decision
Decompose each scenario's artifact score into orthogonal sub-checks and **maximize the deterministic
fraction**. The LLM-judge tier is reserved only for what cannot be checked mechanically. Constraint
checks return `{satisfied, violated, unknown(data-absent)}` rather than a binary.

## Consequences
- Less rides on non-expert rubric judgment; the judge-circularity surface shrinks.
- More upfront effort writing deterministic graph/constraint checks.
- "unknown" results are surfaced, never silently passed (Part specs are sparse — ADR-0006).
