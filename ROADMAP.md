# Fabricius Engine — Roadmap (v1)
_Status: active · Last updated: 2026-08-02 (Phase 1 UX Foundation chartered, operator-authorized)_

## Phase 1 — UX Foundation (post-v1, operator-directed; chartered 2026-08-02)
The primary product surface as a LOCAL, functional, accessible, themeable interface:
conversation → requirements review → design artifact. Not production branding; not deployment.
**Accept:**
- A local browser entry works (`npm run web`).
- The conversation → requirements review → design result flow works end to end.
- Web and text output consume ONE presentation model (no parallel derivation logic).
- The theme implementation is replaceable without changing product components.
- Accessibility fundamentals and one end-to-end flow are covered by deterministic tests.

**Current milestone: M3** — in progress. Shipped: increment 1 (discriminating scenario `gi-i2c-golden`),
increment 2 (recommender wires I²C pull-ups), and structural-check hardening (power/GND short fix;
ADR-0013 §10 coverage triage). The remaining M3 acceptance is **blocked** on catalog + selection work that
no milestone was chartered to do — re-chartered into M4 (category query) and M5 (catalog-driven selection)
below. See the M3 status note.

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
**Deterministic rules only (ADR-0013); no LLM-judge in v1.** ~10 fixed rules (graph/topology + decidable
physics + requirement checks + job-fitness); scenario sets by archetype coverage; calibration set =
known-good positives + mutation-derived negative controls (targeted + non-targeted).
**Accept:** runs in CI per cadence (smoke per-push, full nightly/on-demand); rules crisp; the rule
statements ratified once in plain English; **NCFR = 1 on targeted controls AND every known-good positive
passes** (non-targeted controls ≥ target); recommender NOT required to pass yet (gate wired, not green).

## M3 — Recommender to threshold (semantic; bulk of loop-weeks)
Iterate until the golden set passes. Halt on stall (ADR-0009; ε = 0 under the temp-0 deterministic
oracle) or the cost ceiling.
**Accept:** full eval ≥ threshold; all deterministic **rules** green on golden set; held-out
generalization set ≥ threshold AND within margin X (ADR-0008); per-recommendation cost within budget.

**Status (2026-06-22) — M5 CLOSED (tag `v0.3.0-m5`); the `{1.0, 1.0}` eval gate is REACHED: all 9 golden scenarios green (suite mean
1.0, 0 violations).** Catalog-driven selection (M4/M5) and the category → wiring-template registry (M5)
are complete: the recommender selects via `FUNCTION_ALLOWED_CATEGORIES` → `searchByCategory` and wires
every peripheral through `WIRING_REGISTRY`, with **sensor / led / relay / button / OLED** all live. The
three formerly-red archetypes flipped green by adding **fixture + category + template** — **relay** and
**button** with **zero recommender-core change**; the **OLED** additionally needed a **one-time**
bus-infrastructure extension (the first I²C peripheral to meet the pull-up pass). M3's `{1.0, 1.0}`
all-9-green acceptance — re-chartered into M4 + M5 because the M2-ratified golden set outran the catalog —
is now satisfied. **M5 is CLOSED at tag `v0.3.0-m5` (2026-06-22):** the SPEC §6 v1-"done" checklist is met
and the rollback-to-tip drill passed (clean `c461693`: `npm ci` + lint + typecheck + test 202/202 + full
eval 9/9, 0 violations). (The three token budgets are
honored by **attended operation** under the ~30-turn per-increment cap; numeric per-budget instrumentation
is **deferred to the multi-user milestone** — ADR-0015.)

## Cross-cutting — Validation seam (foundational increment; slotted NEXT, ahead of M4)
**Not a milestone — a small foundational change that unblocks honest framing now and deeper verification
later, without rearchitecting.**
- `RecommendationResult` gains a `claims` / `validation` field, produced by running the existing
  `src/evals/checks/` rule layer over the emitted artifact (structural well-formedness + decidable physics
  + job-fitness — the v1 oracle). Each claim carries a **verification-tier / scope label** (v1 has the
  single tier `structural`). `src/web/artifact-view.tsx` renders that verdict **alongside — never in place
  of —** the standing `<em>Unverified suggestion — not an electrically-checked schematic.</em>`
  disclaimer: both render together, and the honest-framing label is **not** evicted.
- **Claim text states WHAT WAS CHECKED and must not imply electrical/design correctness.** A passing
  structural check renders as e.g. *"Passed structural checks (well-formedness, no power/GND short,
  required part categories present) — NOT an electrical-correctness check"* — **never** a bare checkmark or
  the word "validated", which a user would read as endorsement of a circuit that has **not** been
  electrically checked.
- **Staged-pluggable (posture 3):** the only tier in v1 is `structural`, but the field is the documented
  slot where **per-domain verifiers attach later** — SPICE / electrical simulation, EE-authored or
  standards-sourced rule packs, datasheet-grounded checks — **without** changing the artifact shape, the UI
  seam, or the recommender. Each verifier contributes its own claim, rendered as a **distinct,
  separately-labeled** entry under its tier.
- **Explicit posture (decision of record):** v1 validation is **deliberately bounded** (structural +
  decidable physics; ADR-0013 §10). Output is framed honestly as an **engineer-reviewable starting
  point**, not a certified design. **Depth grows through the seam — adding verifiers over time — not by
  inflating a single monolithic v1 oracle.** **As verifiers are added at the seam, each claim is labeled
  with its verification tier (structural / simulated / standards-checked / etc.) so the UI never collapses
  "passed the checks we ran" into "this design is correct" — tier-labeling is the mechanism that keeps the
  seam honest as it grows.** Each claim stays auditable and the v1 scope shippable.
- **Accept:** the structural verdict renders **alongside the standing honest-framing disclaimer** (the
  disclaimer is not removed), with claim text that **names the tier checked** and **does not imply
  electrical correctness**; the `claims` field carries a **tier/scope label** so future per-domain
  verifiers render as **distinct, separately-labeled** claims; no per-domain (SPICE/standards) verifier is
  required for v1 — the slot exists, empty of advanced verifiers.

## M4 — Search realism + adapter hardening (deterministic)  [RE-SCOPED]
Reconcile fixtures with reality; adapter conformance suite; optional one-off live spike via Digi-Key
**sandbox** (fabricated data; manual; non-CI). **Added (catalog-driven direction):** give
`ComponentSearchProvider` a **structured category query shape** — query by `PartCategory` (+ an optional
attribute filter) — alongside the existing free-text `search` / `getByMpn`; **expose the `PartCategory`
vocabulary at the search boundary** (move/share `PartCategory` + its category-normalization table out of
`src/evals/checks/` so search, recommender, and oracle consume **one** vocabulary); and require **every
provider impl to answer category queries** in the conformance suite.
**Accept:** parametric queries return populated *normalized* fields from fixtures; conformance suite any
future provider impl must pass — **including answering category queries**; documented cassette/fixture
procedure; **selection-relevant category filtering works against the fixtures** (a `PartCategory` query
returns the correct `Part[]`). Live calls never in CI.

## M5 — v1 "done" + catalog-driven recommender selection  [RE-SCOPED]
Make selection **data, not code**: the recommender selects via `FUNCTION_ALLOWED_CATEGORIES` → provider
**category query** (M4), retiring the hardcoded `FUNCTION_QUERIES`. Introduce a **category → pin/wiring
template registry** so a new archetype is addable as **fixture + category + template**, not core
recommender code. Recommender and oracle **unified on one `PartCategory` vocabulary**. The 3 red
archetypes — **oled / button / relay** — are M5's **first proof**: add their fixtures + categories +
wiring templates and the gate goes green with no recommender-core change.
**Accept:** the SPEC §6 checklist all green; the three token budgets honored via attended operation under
the ~30-turn per-increment cap (numeric per-budget instrumentation deferred to the multi-user milestone —
ADR-0015); rollback
drill passed; **the eval gate reaches `{1.0, 1.0}` (all 9 golden scenarios green)**; and **adding an
archetype requires no recommender-core code change — only data (fixture + category) + a wiring template.**
