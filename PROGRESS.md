# PROGRESS — Fabricius Engine
_Loop-writable working memory. Updated every run._

**Current milestone:** M2 (eval harness) — **ORACLE REDESIGN COMPLETE (loop side): deterministic-only,
rules-as-the-unit, judge cut** (approved 2026-06-21; plan `~/.claude/plans/plan-mode-draft-crispy-rose.md`).
All redesign increments (R1–R3 + 4–7) built + gate-green: controlled vocabularies + job-fitness rule +
DS18B20/`wrong-category` control → **judge DELETED** (binary scoring) → rule applicability + M3 violation
count → completeness probe + dropped perpetual-unknown rules → regenerated rules-based proposals. **Test
162/162, 20 suites; eval:smoke empty-oracle exit 0, no judge.** The write-locked contract diffs
(`NOTES/m2-redesign-contract-diffs.md`) are **NOT yet committed** (operator-chosen sequencing: code led
contract), so SPEC/evals-README/ADR-0007 temporarily describe the deleted judge. M1 remains tagged
`v0.1.0-m1`.
**Last good tag:** `v0.1.0-m1` (M1). Prior: `v0.0.2-devcontainer`, `v0.0.1-m0` (M0, rollback drill passed).
**Gate:** green at every increment (`npm ci`+lint+typecheck+test), now **test 141/141, 17 suites**; the
three `eval:*` scripts run and exit 0 (empty-oracle: gate wired, not green — even with 39 drafts staged).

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
- **Devcontainer milestone** (Node 24 dev/CI container) tagged `v0.0.2-devcontainer`; ROADMAP status
  line corrected to M1; **contract write-locks** added to committed `.claude/settings.json`
  (Edit/Write/MultiEdit deny for `evals/**`, `decisions/**`, SPEC/ARCHITECTURE/ROADMAP/CLAUDE.md;
  empirically verified denied).
- **M1 increment 1 (recommender + UI slice):**
  - `TrivialRecommender` (`modules/recommend/trivial-recommender.ts`) — deterministic, prose-then-
    serialize per ADR-0010 (`plan()` returns `{bom, netlist, rationale}`; `recommend()` the contract
    subset). Maps `Requirements` → real fixture-catalog parts → schema-valid BOM + Netlist.
  - End-to-end test `tests/recommend.test.ts` (6 cases): the acceptance bar = BOM + Netlist validate
    against schema; plus deterministic structural checks (real/resolvable parts, no dangling pins,
    BOM completeness) and the degenerate-Requirements path.
  - Minimal React `web` module (`ArtifactView` + `ChatApp`, deps injected) + one UI→artifact e2e test
    (`tests/ui-artifact.test.tsx`, happy-dom per-file; default env stays node). esbuild automatic JSX
    (no extra plugin); `.tsx` lint coverage verified.
  - **Gates run (not assumed):** `npm ci` green, `lint` green (caught + fixed a dead import), `typecheck`
    green, `test` green **28/28** across 6 suites.
- **M1 increment 2 (conversation state machine):**
  - `ConversationStateMachine` (`modules/conversation/conversation-state-machine.ts`) — deterministic,
    pure-over-frozen-transcript control flow, DISTINCT from extraction. States `gathering→ready→complete`
    (complete absorbing); fires `component-search` tool calls on detected needs; termination is
    conditional on a completion signal. M1 keyword detectors stand in for M3 LLM classification; the
    state/transition/termination/tool-call contract is stable.
  - Tests `tests/conversation-state-machine.test.ts` (9, separate from extraction): transition history
    by equality; termination positive AND negative (proves it's conditional) + absorbing-terminal;
    tool-call firing positive AND negative + per-turn structure + fired queries reach the fixture
    adapter (structural wiring, not quality). Fixed a flow-narrowing typecheck error (derive finalState
    from the recorded steps, not the closure-mutated variable).
  - **Gate (run, not assumed):** `npm ci` green; `lint` green; `typecheck` green; `test` green **37/37**,
    7 suites.
- **M1 tagged `v0.1.0-m1`** (operator, between sessions) — M1 milestone complete.
- **M2 eval-harness plan drafted, reviewed, and APPROVED** (2026-06-20). Full plan:
  `~/.claude/plans/plan-mode-draft-crispy-rose.md` (NOT auto-loaded on resume — read it at the start of
  the M2 session). Approved with the *eval-proposals/ read-exclusion correction* + all six decisions
  resolved (see Next). Standing guidance: `NOTES/consulting-log.md`. This session was **persistence-only**:
  no build, no contract-file edits — the `decisions/` write-lock was left untouched (consulting notes
  went to `NOTES/`, not an ADR).

- **Permission-lock fix** (commit `3f3903b`, standalone): the contract deny rules used `./evals/**`
  etc., which matched the `evals`/`decisions` path segment ANYWHERE and wrongly denied `src/evals/**`
  (the loop-buildable engine). Re-anchored every rule to repo root with a leading slash
  (`/evals/**`, `/decisions/**`, `/SPEC.md` …). Verified empirically in-session: write to `src/evals/`
  ALLOWED; writes to top-level `evals/`, `decisions/`, and SPEC/ARCHITECTURE/ROADMAP/CLAUDE.md all
  DENIED. Oracle-data + contract-doc protection unchanged; only the `src/evals/` false-positive removed.
- **M2 deterministic core — increments 1–4 (engine in `src/evals/`, loop-buildable):**
  - **1** (`985a931`) `attr/attribute-access.ts` — typed sparsity-safe accessors `findAttribute /
    numericAttr / boolAttr / stringAttr`; contract `undefined === data-absent` (→ `unknown`).
  - **2** (`ee834bb`) `checks/` framework (pure `(ctx) => {id,status,detail}`, registry, runner) + the
    4 always-decidable structural checks `parts-resolvable`, `bom-completeness`, `netlist-graph`,
    `led-series-resistor` (promotes the inline checks from `recommend.test.ts`).
  - **3** (`2c6986e`) data-dependent checks with the full `satisfied|violated|unknown` trichotomy:
    `led-resistor-value` (Ohm's law), `pullup-present` (I²C-scoped), and 6 `constraint-*` checks
    (supply-rail, through-hole, max-current, battery, form-factor, budget=honest `unknown`/decision 1).
  - **4** (`41df041`) `scoring/` core — `unknown` excluded from denominator; `violated` hard-caps the
    scenario to 0 (judge mean can't rescue); per-archetype suite rollups; `UNSET` thresholds ⇒
    `gate.passed = null` ("wired, not green").
  - **Gate run (not assumed) per increment:** `npm ci` green, lint green, typecheck green (caught 3 real
    errors across the build — dead/mis-homed imports, an over-narrow inferred param type — all fixed
    before commit), test green ending at **104/104**. No new dependencies.
- **Permission-allow widening** (commit `c554271`, standalone): added `npx vitest|tsc|eslint|prettier *`
  and `git push|fetch|pull *` to `permissions.allow`; removed the now-shadowing `git push *` / `npx *`
  from `permissions.ask` so the allow rules take effect (ask > allow). Deny rules UNCHANGED (force-push,
  rm -rf, sudo, secret reads, anchored contract locks). Verified: SPEC.md write still DENIED, npx dev
  commands run un-prompted. (ROADMAP M1→M2 committed separately as `190be5c`.)
- **M2 increments 5–8 (judge tier + runner + calibration + mutator):**
  - **5** (`de1aec2`) `judge/` — `JudgeClient` + `MockJudgeClient` (the CI judge, `descriptor.model ===
    'mock'`) + `aggregateAssertion/aggregateScenario` (N=5 mean + unbiased sample variance = ε per
    ADR-0007/0009).
  - **6** (`9b031d9`) `io/` loaders (source-of-truth = `evals/` ONLY; **no** function reads
    `eval-proposals/`; a test asserts the runner + loader ignore a draft staged there) + empty-oracle
    bootstrap (exit 0, "gate wired, not green") + `report.ts` emitter + `runner/` (run-eval, cli) +
    **wired `eval:smoke|eval|eval:calibrate` to the real runner via vite-node** (no new dep).
  - **7** (`4da4207`) `calibration-metrics.ts` (pure confusion → precision/recall/**NCFR**) +
    `loadCalibration` + `runCalibration`; mock judge tuned to a known confusion matrix → exact metrics.
  - **8** (`a83ee21`) `mutator/` — 5 negative-control mutations, each tripping ONE target check
    (NCFR=1 end-to-end) + **env-gated `PinnedJudgeClient` skeleton** (constructor throws unless
    `FABRICIUS_ENABLE_PINNED_JUDGE=1`; injected transport; never instantiated in CI).
  - **Gate per increment (run, not assumed):** `npm ci`+lint+typecheck+test green, ending **134/134, 16
    suites**; `eval:smoke` exits 0 with the env-gate unset. No new dependencies.
- **M2 increment 9 (proposal staging + loop-drafted proposals):** (`7fe311f`) `proposals/` — `Citation`
  (mandatory at the type level on every rubric assertion; `verified:false` literal so the loop can never
  self-certify) + the guarded `writeProposalBundles` (targets `eval-proposals/` ONLY; defensive guard +
  test that nothing is written under `evals/`). Generated **39 drafts** for 6 archetypes (8 scenarios,
  13 cited Adafruit/SparkFun/Arduino/datasheet assertions, 25 self-validated negative controls) +
  `eval-proposals/README.md` (promotion workflow). Re-verified the runner ignores them: `eval:smoke`
  still empty-oracle + exit 0 with 39 drafts present. Gate green; test **141/141, 17 suites**.

## In progress
- **None on the loop side — the deterministic-only oracle redesign (R1–R3 + increments 4–7) is COMPLETE
  + gate-green.** Loop increments (each own commit): R1 vocabularies (`1c185d3`), R2 job-fitness
  (`11e1428`), R3 DS18B20/`wrong-category` (`99645be`); **4 judge DELETED** (`1f6c0ab`), **5 rule
  applicability + M3 violation count** (`06845df`), **6 completeness probe + dropped perpetual-unknown
  rules** (`fbbfc4b`), **7 regenerated rules-based proposals** (`aebdb14`). Test **162/162, 20 suites**.

## Next (M2 — HUMAN-GATED work only; the loop is done until M3)
- **Commit the contract diffs** (`NOTES/m2-redesign-contract-diffs.md`, drafts `43767fa`+`1a42c0c`): new
  `decisions/0013` (deterministic-only v1 oracle; ε=0 + the M3 false-stall secondary-signal note §7);
  amend ADR-0004 (deterministic-only), ADR-0007 (DO-NOT-IMPLEMENT banner / superseded-for-v1), ADR-0009
  (ε=0, suite quantum), ADR-0008 (re-tune X vs `1/N_archetype`); SPEC §5/§6; `evals/README.md`; ROADMAP
  M2/M3. **Until committed, SPEC/evals-README/ADR-0007 describe the deleted judge** (operator-chosen
  sequencing — code led contract).
- **Ratify the rule statements** — `eval-proposals/rules.json` (11 plain-English statements; verify the
  4 optional citations). This is the only recurring human gate.
- **Promote** approved rule statements + scenarios (with `expectRules`) + negative controls from
  `eval-proposals/` into the write-locked `evals/{rules,scenarios,calibration}/`; set
  `evals/thresholds.json` (deterministic thresholds; NCFR=1 + known-good-pass + completeness probe).
  That turns the wired gate green → M3.
- **HARD-GATE (human-only):** committing the contract diffs; authoring `evals/`; rule-statement
  ratification; any `Part`-schema change.

## Blockers
- None. (Resolved: Node toolchain was absent from the automation shell; Node 24 LTS now installed and pinned.)

## Known issues / deferred
- 5 dev-only npm-audit advisories, all in the **vitest/vite/esbuild** toolchain (critical: vitest-UI
  arbitrary file read/exec; high: vite `server.fs.deny` bypass on Windows; 3× moderate: esbuild
  dev-server CORS, vite path-traversal, launch-editor NTLM on Windows). **Production deps (ajv, react,
  react-dom): 0 vulnerabilities.** None is reachable in our flow — we never run the Vitest UI server
  or a Vite dev server, and the Windows-specific ones don't apply (Linux container). Fix requires a
  breaking `vitest@4` upgrade — deferred, not silenced; revisit in a maintenance increment. Does not
  affect CI, tests, or runtime.
