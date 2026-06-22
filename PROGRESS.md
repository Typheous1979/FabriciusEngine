# PROGRESS — Fabricius Engine
_Loop-writable working memory. Updated every run._

**Current milestone:** **M3 — recommender to threshold** (M2 shipped, tagged `v0.2.0-m2`:
deterministic-only oracle; LLM-judge DELETED; rules-as-the-unit). **M3 increments 1–2 COMPLETE:** the
first **discriminating** scenario `gi-i2c-golden` is in the locked `evals/` (now **9 scenarios**) AND the
recommender now passes it — so the gate measures **recommender quality, not just fixture presence**, and
the recommender has made its first real quality gain. Increment 1 added the scenario the M1 stub scored
**0** (it ignored `req.io.i2c` → omitted the I²C pull-ups → `pullup-present` violated); increment 2 taught
the recommender to wire SDA/SCL pull-ups to VCC when `io.i2c > 0`, flipping gi-i2c-golden (and the pull-up
half of oled-golden) to satisfied — with **no perturbation to non-I²C designs** (the change is gated on
`io.i2c > 0`).
**Gate posture (2026-06-22, after M5 button + OLED): GREEN — the `{1.0, 1.0}` eval gate is REACHED.**
Full-eval suite mean **1.000 (9/9)**, **0** decided-violations, selfConsistent — **all golden scenarios
green** (up from 0.778). The last two reds flipped: **button** (active-low with an explicit external
pull-up) and **OLED** (I²C — its SDA/SCL join the SAME bus net as the pull-ups, the registry meeting the
bus pass). All five archetype families — sensor / led / relay / button / OLED — are registry-driven.
(M5 milestone CLOSURE — SPEC §6 checklist, token budgets, rollback drill — is still pending; the eval gate
is met, the whole milestone is not yet closed.) CI gate of record
(ci/lint/typecheck/test) stays green; the full eval now also passes (1.0) — no longer a deliberate red.
**Known limit (gi-i2c-golden):** `pullup-present` is satisfied on **category-presence** (a resistor tied
to VCC), so it discriminates on pull-up **presence, not value** — the 220Ω fixture satisfies it though real
I²C pull-ups are ~4.7 kΩ; v1 has no pull-up-value rule (ADR-0013 §10 scope). Candidate for a value rule if
a richer catalog lands (M4).
**Oracle hardening (post-NUL-fix, 2026-06-21):** two source files were committed **binary** via embedded
NUL delimiters (defeating diff-level review through PRs #1–#2); fixed to escaped-NUL source form (now
line-diffable) and the harness NUL hazard recorded (NOTES/consulting-log.md, inline comments). Then
`src/evals/checks/structural.ts` was reviewed line by line: **1 correctness bug FIXED** — `netlist-graph`
now detects a **power/GND short** (a net carrying both a power and GND pin; previously scored satisfied) —
and **2 accepted v1 limits recorded** (ADR-0013 §10 amendment drafted in
`NOTES/m2-redesign-contract-diffs.md`): #2 floating non-power/GND pin (a spare pin is legitimate), #3
spurious BOM part (one-directional `bomCompleteness`). Overclaiming detail strings corrected. **The oracle
certifies structural well-formedness + power/GND short-freedom — NOT signal-pin net-role correctness or
BOM-superset-freedom.**
**Last good tag:** `v0.2.0-m2` (M2). Prior: `v0.1.0-m1` (M1), `v0.0.2-devcontainer`, `v0.0.1-m0`.
**Gate:** `npm ci`+lint+typecheck+test green; **test 202/202, 28 suites**. (`npm run eval` now **GREEN at
1.000 / 9-of-9, 0 violations** — the `{1.0, 1.0}` eval gate is reached.)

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
- **M5 — catalog-driven selection + wiring registry: the `{1.0, 1.0}` eval gate is REACHED.** All three
  first-proof archetypes are live on the registry: **relay** (PR #9, merged), then **button** + **OLED**
  (this increment) → eval **0.778 → 1.000 (9/9), 0 violations, all green**. Each archetype = fixture +
  category + template; **relay + button needed ZERO recommender-core change**, the **OLED** additionally
  needed a **one-time** I²C bus-infrastructure extension (`WireContext.joinI2c` + the pull-up pass now ties
  I²C peripherals onto the bus net — the "registry meets the bus pass" seam the relay JOURNAL flagged;
  future I²C peripherals are template-only). Prior 7 scenarios **byte-identical** through both increments.
  Button is active-low with an **explicit external pull-up** (chosen over an invisible internal pull-up;
  rationale in JOURNAL/template). On branch `feat/m5-button-oled`, **not yet PR'd** — awaiting operator
  review. Charter **fulfilled, not amended** (ADR-0014 Decision 2 + ROADMAP M5); status delta drafted to
  `NOTES/roadmap-status-m5-complete-button-oled.md`.
- **Remaining to CLOSE M5 (beyond the eval gate, per M5 Accept):** the SPEC §6 v1-"done" checklist all
  green; the three token budgets instrumented + within caps; a rollback drill. The eval gate is met; the
  full milestone is not yet closed.

## Next (M3 — recommender to threshold)
- **M3 increments 1–2 — DONE (2026-06-21):** discriminating scenario `gi-i2c-golden` promoted (stub 0 /
  hand-correct 1.0 / controls), then the recommender taught to wire I²C pull-ups → gi-i2c-golden green.
  Suite mean **0.667** (6/9), **3** decided-violations.
- **PR decision (operator):** open the PR for increments 1+2 **together** (1 alone adds a deliberately-red
  scenario; 2 is its fix) so `main` never carries a red-in-isolation commit. Awaiting operator review.
- **M3 is now catalog-limited:** the 3 remaining reds (oled/button/actuator) are **fixture-blocked** —
  job-fitness can't pass without OLED/pushbutton/relay fixtures (M4). No further recommender-quality gain
  is measurable on the current catalog until M4 lands those fixtures (or another satisfiable-today
  discriminator is authored). Decide: jump to M4 fixtures, or author more current-catalog discriminators.
- **Open v1 limit:** the **completeness-probe gap** — a spurious/redundant extra part (resolvable, in the
  BOM, floating passive pins) passes EVERY rule and ESCAPES (NCFR proves soundness, not completeness —
  ADR-0013 §10) — plus a candidate **pull-up-value** rule (gi-i2c-golden discriminates on pull-up
  presence, not the ~4.7 kΩ value).
- **HARD-GATE (human-only):** authoring `evals/`; any `Part`-schema change; provider/live-API; tagging v1.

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
