# JOURNAL — Fabricius Engine
_Append-only. Newest entry on top. One entry per run/checkpoint._

## 2026-06-16 — M0 complete: scaffold green, tagged v0.0.1-m0
- **Increment:** Resolved the Node-toolchain blocker (Node 24.16.0 LTS at `/usr/local/bin`; pinned via
  `.nvmrc` + `engines.node >=24`; CI bumped to node 24). Built the M0 TS scaffold: four data models + ajv
  JSON-schema validators, the normalization layer (unit-bearing string parser, ADR-0006), a fixture
  `ComponentSearchProvider`, `LlmClient` + `MockLlmClient`, `ConversationModule` extraction, and the
  `Recommender` contract. Strengthened ADR-0006 with the realism method + concrete provider field names.
- **Gates (run, not assumed):** `lint` green (exit 0); `typecheck` green after fixing one test
  type-widening error (literal not narrowed to the enum); `test` green 21/21 across 4 suites; `npm ci` green.
- **Audit:** production deps (ajv) 0 vulnerabilities; 5 dev-only advisories in esbuild→vite→vitest
  (dev-server CORS + Deno RCE — neither affects CI/tests/runtime). Deferred the breaking `vitest@4`
  upgrade; recorded, not silenced.
- **Eval delta:** n/a (harness is M2).
- **Token spend:** loop-build (this run) — not separately metered yet; instrument in M1/M2.
- **Handoff:** M0 acceptance met and tagged `v0.0.1-m0`; rollback drill passed. Next: M1 thin
  end-to-end slice (see PROGRESS.md → Next).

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
