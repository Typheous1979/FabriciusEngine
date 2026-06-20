# JOURNAL — Fabricius Engine
_Append-only. Newest entry on top. One entry per run/checkpoint._

## 2026-06-20 — M1 increment 1: recommender + React UI slice (schema-valid, gate green)
- **Pre-work (this session, manual-approve):** corrected the stale ROADMAP status line (M0→M1) before
  locking it; tagged the devcontainer milestone `v0.0.2-devcontainer` (annotated, on the devcontainer
  commit); added contract write-locks to committed `.claude/settings.json` (Edit/Write/MultiEdit deny
  for `evals/**`, `decisions/**`, SPEC/ARCHITECTURE/ROADMAP/CLAUDE.md) and **empirically verified** them
  (3/3 probe edits denied; rules live in-session). Loop-memory files (PROGRESS/JOURNAL) stay writable.
- **Increment (M1 slice, ADR-0010 / ADR-0005 / ADR-0006):**
  - `TrivialRecommender` — deterministic `Requirements → {bom, netlist}` over the fixture catalog. No
    LLM dependency (hardcoded M1 logic); prose-then-serialize *shape* preserved via `plan()` →
    `{bom, netlist, rationale}`, with `recommend()` returning the `{bom, netlist}` contract subset. New
    file alongside the `recommender.ts` interface (mirrors fixture-provider / mock-llm-client pattern).
  - Wiring builder emits an internally-consistent netlist (shared VCC/GND rails, per-peripheral GPIO
    signal nets, LED-through-resistor) — schema-valid AND referentially sound (no dangling pins).
  - Minimal React `web` module: `ArtifactView` (BOM table + wiring list) + `ChatApp` (injected
    conversation/recommender/provider — deterministic, offline). Kept OUT of the core barrel so Node
    core never pulls React/DOM (ARCHITECTURE module boundaries).
  - Tests: `tests/recommend.test.ts` (6, e2e schema-validation = M1 acceptance + structural checks) and
    `tests/ui-artifact.test.tsx` (1, UI→artifact via happy-dom + Testing Library). Tooling: esbuild
    automatic JSX (no plugin), happy-dom opted in per-file so the default test env stays node.
- **Scope discipline:** NO recommendation-quality work (that is M3 behind the M2 harness). M1 is split —
  this increment is the recommender + UI slice; the conversation **state machine** (transitions/
  termination) is increment 2. **M1 milestone is NOT yet complete; not tagged.**
- **Gates (run, not assumed):** `npm ci` green (184 pkgs); `lint` green (caught a dead `Netlist` import,
  fixed; `.tsx` rule coverage verified via a probe); `typecheck` green; `test` green **28/28**, 6 suites.
- **Audit:** 5 dev-only advisories, all vitest/vite/esbuild (1 critical vitest-UI, 1 high vite-fs-deny,
  3 moderate) — none reachable (no UI/dev server; Linux). Production deps (ajv, react, react-dom): 0.
  Breaking `vitest@4` fix still deferred (see PROGRESS). Added deps: react/react-dom (prod),
  @types/react(-dom) + @testing-library/react + happy-dom (dev).
- **Eval delta:** n/a (harness is M2).
- **Token spend:** loop-build — still not separately metered (instrument in M2); attended/supervised
  build session (manual-approve → bypass under human watch), well within the per-increment cap
  (≪ 30 turns). No unattended metered run → no dollar-ceiling figure to record this run.
- **Handoff:** M1 increment 1 green and committed. Next: M1 increment 2 (conversation state machine),
  then tag M1. HARD-GATE items (authoring `evals/`, judge calibration, provider/live-API) remain human-only.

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
