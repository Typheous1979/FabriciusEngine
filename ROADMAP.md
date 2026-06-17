# Fabricius Engine — Roadmap (v1)
_Status: active · Last updated: 2026-06-15_

**Current milestone: M1 (thin end-to-end slice).** M0 complete — tagged `v0.0.1-m0`.

> Read-only contract. Each milestone is gated by its acceptance criteria. Dependency order is binding:
> schema (M0) before harness (M2); a slice (M1) before quality iteration (M3).

## M0 — Skeleton, contracts, schema (deterministic)
Realism check FIRST (done — ADR-0006), then scaffold, contracts, frozen schemas.
**Accept:**
- Cold clone → `npm ci` → `lint`+`typecheck`+`test` green in CI.
- Fixture-backed search returns a typed `Part[]`.
- All four data models (`Requirements`, `Part`, `BillOfMaterials`, `Netlist`) have JSON-schema
  validators with passing/failing unit tests.
- `ConversationModule` extraction test: frozen transcript → expected `Requirements` by
  equality/containment; no judge.
- Realism evidence recorded (ADR-0006).
- Tagged release; rollback demonstrated.

## M1 — Thin end-to-end slice (deterministic)
Implement the seam with trivial recommender logic + minimal chat UI / artifact view.
**Accept:** frozen transcript→`Requirements` asserted; `Requirements`→artifact validates against schema;
conversation tested on frozen transcripts (extraction, state transitions, termination); one UI→artifact
e2e test. No quality claims.

## M2 — The oracle (eval harness)
Decomposed deterministic-first scoring + minimized LLM-judge; three scenario sets by archetype coverage;
judge per ADR-0007; calibration set includes deliberately-broken negative controls.
**Accept:** runs in CI per cadence (smoke per-push, full nightly/on-demand); deterministic sub-checks
crisp; judge precision/recall ≥ targets on the calibration set including negative controls; recommender
NOT required to pass yet (gate wired, not green).

## M3 — Recommender to threshold (semantic; bulk of loop-weeks)
Iterate until the golden set passes. Halt on stall (ADR-0009) or the cost ceiling.
**Accept:** full eval ≥ threshold; all deterministic sub-checks green on golden set; held-out
generalization set ≥ threshold AND within margin X (ADR-0008); per-recommendation cost within budget.

## M4 — Search realism + adapter hardening (deterministic)
Reconcile fixtures with reality; adapter conformance suite; optional one-off live spike via Digi-Key
**sandbox** (fabricated data; manual; non-CI).
**Accept:** parametric queries return populated *normalized* fields from fixtures; conformance suite any
future provider impl must pass; documented cassette/fixture procedure. Live calls never in CI.

## M5 — v1 "done"
**Accept:** the SPEC §6 checklist all green; three token budgets instrumented and within caps; rollback
drill passed.
