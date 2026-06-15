# ADR-0003: Requirements scope fence + enumerated fields
Status: Accepted (2026-06-15)

## Context
Conversation extraction must be assertable deterministically (equality/containment), never via an LLM
judge. Free-form requirements would force a judge and reintroduce noise.

## Decision
`Requirements` is a typed/enumerated schema: `projectType` (enum), `mcu` (enum family + optional part),
`supply` (railVolts + source enum), `io` (integer counts), `functions` (enumerated tags), `constraints`
(typed discriminated union). The ONLY free-text field is `notes`, which is **excluded from assertions
and scoring**. `unspecified`/`none`/empty are first-class values. Frozen in M0 with the same discipline
as the netlist fence (ADR-0002).

## Consequences
- Extraction tests assert equality on scalars/enums and containment on arrays — no judge.
- Exact enum members are finalized in M0 (informed by the realism check + initial archetypes).
- Adding/altering fields later is a schema change requiring its own ADR.
