# ADR-0001: Requirements-object seam between conversation and recommendation
Status: Accepted (2026-06-15)

## Context
The design dialogue is multi-turn and noisy. Scoring artifacts produced by a live conversation would
force an expensive, noisy simulated-user harness. We need a clean, testable boundary.

## Decision
Introduce a typed `Requirements` object as the boundary:
- `ConversationModule: (transcript) => Requirements`
- `Recommender: (Requirements, catalog) => { bom, netlist }` — a near-pure function.

## Consequences
- The conversation is tested by extraction on frozen transcripts (ADR-0005); the recommender is the
  deterministic-friendly eval target.
- No simulated-user harness.
- `Requirements` must be frozen early and kept typed/enumerated (ADR-0003).
