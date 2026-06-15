# JOURNAL — Fabricius Engine
_Append-only. Newest entry on top. One entry per run/checkpoint._

## 2026-06-15 — M0 kickoff: realism check + contract instantiation
- **Increment:** Initialized the repo. Ran the M0 parametric-data realism check (3 providers, parallel
  research). Instantiated the durable contract + 12 ADRs.
- **Key finding:** All three distributor APIs (Octopart/Nexar, Digi-Key, Mouser) return parametric specs
  as a **sparse, generic attribute list of unit-bearing strings**, not typed numeric fields → `Part`
  carries `attributes: ParametricAttribute[]` + a normalization layer; sparsity is first-class.
  Distributor ToS prohibit persisting their data → the catalog is a **live query surface**, not an owned
  DB; fixtures are synthetic shape-replicas; the M4 live spike uses the Digi-Key sandbox. (ADR-0006.)
- **Eval delta:** n/a (harness not built until M2).
- **Token spend:** loop-build (this run) — not separately metered yet; instrument in the scaffold.
- **Handoff:** Next run scaffolds the TS project + CI and implements the four data models with
  validators (see PROGRESS.md → Next).
