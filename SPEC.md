# Fabricius Engine — Product Specification (v1)
_Status: active · Last updated: 2026-08-02 (§4 UI amendment, operator-authorized) · Owner: single operator_

> This file is part of the **durable contract** the autonomous build loop reads on every run.
> It is read-only to the loop. If SPEC, ARCHITECTURE, and ROADMAP appear to conflict, **STOP and
> hand back to the human** — do not guess. The non-goals in §4 are **hard fences**: do not build past them.

## 1. Problem
A locally-run, single-operator web app where one user converses with an AI to scope a hobbyist
electronics project. The AI runs a design dialogue, searches real components through a swappable
distributor-API adapter, and emits two structured artifacts: a **bill of materials** (BOM) of real,
in-catalog parts, and a **connection/wiring suggestion**. v1 output is an *unverified suggestion*,
not a checked schematic.

## 2. User & core jobs
Single operator (the author), local machine, no accounts/auth/multi-tenancy. Three jobs — remove
any one and v1 is pointless:
1. Hold a useful design conversation that converges on a structured `Requirements` object.
2. Search and select appropriate real components from a distributor catalog.
3. Produce a parts list (`BillOfMaterials`) + a structured wiring suggestion (`Netlist`).

## 3. In scope (v1)
- The design dialogue (conversation → typed `Requirements`).
- Component search via a fixture-backed adapter in all tests/CI (live provider deferred; see ARCHITECTURE.md).
- The two structured artifacts: `BillOfMaterials` + `Netlist`.
- The evaluation harness that governs semantic quality (ROADMAP.md M2; evals/README.md).

## 4. Non-goals — hard fences (do NOT build)
- No schematic/PCB editor, visual canvas, or drag-drop.
- No Gerber generation or PCB-manufacturer integration.
- No 3D/CAD/enclosure/printer features.
- No accounts, auth, or multi-tenancy.
- No electrical-rules validation / correctness verification of the wiring (v1 output is a *suggestion*).
- No polished production branding or marketing UI ("looks right" has no oracle). AMENDED 2026-08-02
  (operator-authorized): a functional, accessible, themeable LOCAL interface — chat pane +
  requirements review + rendered artifact — IS in scope (Phase 1 UX Foundation, ROADMAP.md); its
  oracles are accessibility fundamentals and tested flows, never aesthetics.
- No premature service extraction (clean module boundaries only; no RPC/network scaffolding).
- No persisted parts database built from provider data — distributor ToS prohibit it; the catalog is a
  **live query surface** (ADR-0006).

## 5. The oracle — how "good" is decided
Two tiers:
1. **Deterministic plumbing** (chat state, search adapter, data models, contracts): standard TDD. A
   failing behavioral test → the loop makes it pass. Safe to run unattended.
2. **Semantic quality** (are the picks usable? is the wiring sound?): governed by the **evaluation
   harness** as a set of **deterministic RULES** (graph/topology + decidable physics + requirement
   checks + job-fitness; ~10, fixed), each returning {satisfied | violated | unknown}. **There is no
   LLM-judge tier in v1** (ADR-0013) — appropriateness/fitness scoring beyond category-presence is
   **out of v1 scope**, deferred to a post-v1 milestone (with a one-time expert review then). Rule
   integrity is proven mechanically by the negative-control mutator (NCFR). See evals/README.md.

Human judgment is reserved for exactly one place: a **one-time, plain-English ratification of the rule
statements** (and any new rule when added) — never circuit judgment. Everything else is governed by
tests + the harness.

## 6. Definition of v1 "complete"
- Chat flow works end-to-end (conversation → `Requirements` → artifacts).
- Component search returns real, structurally valid results (tested against fixtures).
- Recommender produces a `BillOfMaterials` + a structured `Netlist`.
- Eval harness exists, runs in CI, and passes its threshold on the golden set (all deterministic
  rules; **no judge** — ADR-0013).
- Held-out generalization set passes within margin (ADR-0008).
- All tests green; clean rollback to any tagged release.

## 7. Key terms
- **Requirements** — the typed, enumerated design-intent object at the conversation↔recommender
  boundary (ADR-0001, ADR-0003).
- **Netlist** — components, pins, pin roles, nets; *netlist-shaped, not EDA-complete* (ADR-0002).
- **Golden / generalization / calibration sets** — see evals/README.md and ADR-0008.
- **Archetype** — a class of project (e.g., "MCU + I²C sensor logger") used to size scenario coverage.
