# ADR-0002: Netlist scope fence — netlist-shaped, not EDA-complete
Status: Accepted (2026-06-15)

## Context
Later phases add a KiCad-like editor that needs a netlist, but a full EDA model is out of v1 scope and
electrical-rules validation is an explicit non-goal.

## Decision
The v1 `Netlist` captures only: components, pins, pin roles `{power|GND|GPIO|passive|signal}`, and nets.
It MUST NOT include footprints, physical package/layout entities, net classes, or full electrical-type
modeling. "Forward-compatible with the future editor" means netlist-**shaped**, not EDA-complete.

## Consequences
- Forward-compatible without gold-plating.
- Netlist schema-validity is a **structural** gate only; semantic correctness is governed by the eval
  harness, not by schema validation.
