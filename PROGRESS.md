# PROGRESS — Fabricius Engine
_Loop-writable working memory. Updated every run._

**Current milestone:** M0 complete → M1 next (thin end-to-end slice).
**Last good tag:** `v0.0.1-m0` (lint + typecheck + test green; rollback drill passed).

## Done
- Repo initialized (git, `main`); `.claude/settings.local.json` untracked, `.claude/settings.json` tracked.
- Durable contract + 12 ADRs + evals scoring spec instantiated and committed.
- M0 parametric-data realism check (3 providers, doc + sample-response review) → ADR-0006: distributor
  APIs return sparse attribute-lists of unit-bearing strings; ToS prohibit a persisted parts DB; Digi-Key
  sandbox chosen for the M4 spike.
- Node 24.16.0 LTS toolchain resolved; pinned via `.nvmrc` + `engines.node >=24`; CI on node 24.
- TS scaffold: four data models + ajv JSON-schema validators; normalization layer; fixture
  `ComponentSearchProvider`; `LlmClient` + `MockLlmClient`; `ConversationModule` extraction; `Recommender`
  contract; four test suites.
- **Gates run (not assumed):** `lint` green, `typecheck` green, `test` green (21/21, 4 suites), `npm ci` green.
- Tagged `v0.0.1-m0`; rollback drill passed (checkout tag → `npm ci` → tests green).

## In progress
- None.

## Next (M1 — thin end-to-end slice)
1. Trivial `Recommender` impl: `(Requirements, fixture catalog) → {bom, netlist}` (hardcoded logic; ADR-0010 prose-then-serialize shape).
2. End-to-end test: frozen `Requirements` → artifact validates against BOM + Netlist schema.
3. Minimal React chat + artifact view; one UI→artifact e2e test.

## Blockers
- None. (Resolved: Node toolchain was absent from the automation shell; Node 24 LTS now installed and pinned.)

## Known issues / deferred
- 5 dev-only npm-audit advisories (esbuild→vite→vitest: dev-server CORS + Deno RCE). Production deps
  (ajv): 0 vulnerabilities. Fix requires a breaking `vitest@4` upgrade — deferred, not silenced; revisit
  in a maintenance increment. Neither advisory affects CI, tests, or runtime (no esbuild dev server, no Deno).
