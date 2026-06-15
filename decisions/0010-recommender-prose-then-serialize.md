# ADR-0010: Recommender reasons in prose, then serializes
Status: Accepted (2026-06-15)

## Context
Using constrained/structured decoding as the *reasoning medium* degrades an LLM's reasoning quality — the
model reasons better in free natural language than while emitting a rigid schema.

## Decision
The recommender **reasons in natural-language prose first**, then a final step **serializes** the
conclusion into the typed `BillOfMaterials`/`Netlist` schema. Structured/constrained output is used ONLY
at the serialization step, never as the reasoning medium.

## Consequences
- Better reasoning quality; a distinct, independently-testable serialization step.
- `LlmClient` exposes both a free-form completion and a structured-output call.
