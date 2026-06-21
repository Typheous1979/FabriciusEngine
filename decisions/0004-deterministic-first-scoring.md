# ADR-0004: Deterministic-first scoring; minimize the LLM-judge tier
Status: Accepted (2026-06-15); Amended 2026-06-21 (ADR-0013)

## Context
LLM-as-judge is noisy and shares blind spots with the LLM maker (circularity). Over-reliance on holistic
judgment is the project's top risk, especially since the operator is not an electronics expert.

## Decision
Decompose each scenario's artifact score into orthogonal sub-checks and **maximize the deterministic
fraction**. **For v1 the LLM-judge tier is CUT entirely (ADR-0013): the oracle is deterministic-only, with the
deterministic RULE as the validation unit.** Appropriateness judgment is deferred to a post-v1
milestone. Constraint
checks return `{satisfied, violated, unknown(data-absent)}` rather than a binary.

## Consequences
- Less rides on non-expert rubric judgment; the judge-circularity surface shrinks.
- More upfront effort writing deterministic graph/constraint checks.
- "unknown" results are surfaced, never silently passed (Part specs are sparse — ADR-0006).
- The maker-circularity risk this ADR names is **resolved for v1** by removing the judge tier
  (ADR-0013); the accepted cost is that appropriateness goes unscored in v1 (SPEC §1 "unverified
  suggestion").
