# PROGRESS — Fabricius Engine
_Loop-writable working memory. Updated every run._

**Current state (2026-07-04): ALL chartered milestones CLOSED — M0 → M5** (M3's `{1.0, 1.0}` acceptance
was re-chartered into M4+M5 and is satisfied). **Last tag: `v0.3.0-m5`** (M5 closure, on `c461693`).
Post-M5 work is **operator-directed per increment**: the CLI conversation interface (PRs #14–#16,
`npm run cli`), the recommender honesty fixes (PR #17), and the **M6 milestone** — representational
honesty: vocabulary (PR #33), MCU family→part resolution (PR #34), power-model rail-awareness — schema +
checks (PR #36), interviewer + extraction rail-awareness — input-vs-logic voltage (PR #37), the
completion-regex anchor-fix — #38 interim mitigation (PR #40, merged, main tip `9bea4ce`), and **#39 —
LLM-based completion + sufficiency detection replacing the keyword regex** (this run, PR open; closes #39
only — #38 closes manually after the operator's live validation). Live CLI testing surfaced observations
#24/#25/#35, the premature-completion bug #38, and #39 (2026-07-04).
**Tracking surface: GitHub issues #18–#35** (source of truth for open defects/work-items, NOT this file).
Milestones: M6 (#21/#22/#25/#26/#30/#35) + Docs & contract sweep (#27/#28/#29/#31).

**Gate (RUN 2026-07-04 on `feat/m6-llm-completion`, off main `9bea4ce`, in-container — not assumed):**
`npm ci` ✓ → `lint` ✓ → `typecheck` ✓ → `test` **276 passed | 17 skipped, 38 files** ✓ → full eval
**9/9, suiteMean 1.000, 0 violations, gate=pass** ✓ (byte-identical — eval isolation re-verified: src/evals
imports only shared/models, never the state machine or an LLM client). Deterministic passes 258→276 (judgment
mechanism + prompt-back + anti-drift mirror; the that's-all/looks-good/I'm-done flip was the red-then-green
anchor); env-gated skips **5→17** — the 12 new real-model judgment tests (E1–E4) self-skip without
`ANTHROPIC_API_KEY`; CI stays hermetic.

**Standing reporting rule (operator, 2026-07-03):** every increment report must explicitly confirm
PROGRESS.md and JOURNAL.md were updated — treat that as part of gate-green. (This file had gone stale
across the M5-closure → CLI → #17 increments; the debt was cleared this run.)

## Done (milestone level — full per-increment history lives in JOURNAL.md)
- **M0** — contracts + 12 ADRs, four data models with ajv validators, fixture search provider,
  extraction tests; tagged `v0.0.1-m0` (+ `v0.0.2-devcontainer`: Node 24 container, contract
  write-locks in `.claude/settings.json`).
- **M1** — thin end-to-end slice: `TrivialRecommender`, React `ArtifactView`/`ChatApp`,
  `ConversationStateMachine`; tagged `v0.1.0-m1`.
- **M2** — the deterministic oracle (ADR-0013; LLM-judge deleted): `src/evals/` checks framework,
  trichotomy rules, scoring, runner, calibration, negative-control mutator (NCFR=1); 9 ratified golden
  scenarios in locked `evals/`; tagged `v0.2.0-m2`.
- **M3 → M4 → M5** — recommender to threshold, re-chartered through catalog realism + the registry:
  category-query search boundary (M4); catalog-driven selection + `WIRING_REGISTRY` with the one-time
  I²C bus seam (`joinI2c`); all five archetypes (sensor / led / relay / button / OLED) live; **the
  `{1.0, 1.0}` eval gate REACHED — 9/9 green, 0 violations**; blocking per-push `eval:smoke`
  (7 scenarios) in ci.yml; role-aware BOM aggregation; ADR-0015 (attended operation = v1 cost control;
  numeric budget instrumentation deferred to multi-user); rollback drill at `c461693`; **M5 CLOSED,
  tagged `v0.3.0-m5`** (ROADMAP status updated via lift-lock).
- **CLI conversation interface (post-M5, PRs #14–#16)** — `src/presentation/` single-source honesty
  phrasing + plain-text `renderArtifactText`; `AnthropicLlmClient` (Haiku 4.5 default,
  `ANTHROPIC_MODEL` override; forced tool-use extraction; env-gated integration tests); `Interviewer`
  + the interactive `npm run cli` loop (real LLM → conversation → recommender → rendered artifact;
  prints extracted `Requirements` as a diagnostic).
- **Recommender honesty fixes (PR #17, `705b56f`)** — `RecommendationResult.coverage` (silent omission
  → honest "requested but not in the catalog (omitted, not substituted)" lines; never substitutes);
  honest count aggregate (BOM ×N + one wired representative + the unmissable multi-unit note); single
  shared I²C bus (one pull-up pair; latent two-bus bug gone). Recorded as issues #18–#20 (closed).

## In progress
- **M6 vocabulary (#21) & MCU resolution (#30) — MERGED** (PRs #33/#34, main tip `6029866`). rtc +
  display-lcd served; strip honestly omitted; atmega328-arduino + rp2040 resolve to real MCU parts
  (`MCU_QUERIES` extracted, recommender import-only). #21 stays OPEN (substitution class = epic #25).
- **M6 power-model rail-awareness — schema + checks (part of #22) — MERGED** (PR #36, main tip `65d2044`).
  `supply` gained optional `rails?: Array<{volts, name?}>` (additive; old `{railVolts, source}` stays
  ajv-valid); `constraint-supply-rail` matches each part to SOME declared rail (flattening fix);
  `led-resistor-value` **unknown** under multi-rail; `constraint-battery` unchanged. Byte-identical when
  `rails` absent → eval 9/9.
- **M6 interviewer + extraction rail-awareness (part of #22) — MERGED** (PR #37, main tip `a4b3491`).
  **Option 1 — prompting only, NO schema change** (`supply.rails[]` from #36 is sufficient). Fixes
  the recurring "ESP32 over USB → `railVolts:5` → 3.3V ESP32 false-flags" bug (#35) by teaching the
  INPUT-vs-LOGIC voltage distinction. **Surface A** (`interviewer-prompt.ts`, un-gateable): power clause now
  distinguishes input from the MCU's own logic voltage (infers board logic voltage, doesn't ask the
  hobbyist); NEW "never silently assume voltage" sibling rule surfaces the inference for confirmation (#24
  mitigation); summary lists inferred rails. **Surface B** (`buildExtractionPrompt`, gate-able): guidance to
  set `railVolts` = logic voltage and populate `rails[]` only for genuine multi-rail; single-voltage stays
  single-rail. **Deliberate v1 choice:** bare ESP32-on-USB → `railVolts:3.3`, no `rails[]` — the 5V USB
  *input* is dropped for single-rail designs (input-side checks have nothing to read; documented future
  consideration). **Escalation fallback (documented, NOT built): Option 2 = a schema `inputVolts` field.**
  Tests: D1 guidance-present (red-then-green) + D2/D3 module-seam/back-compat (deterministic, CI); E1–E3
  real-model extraction (env-gated, drives `extract()` so the guidance is in the loop — the ONLY proof the
  model populates rails; skip in CI). **#22 stays OPEN** — the two netlist rail-blind gaps (rail-to-rail
  short, wrong-rail pull-up) remain deferred netlist-rail-identity work.
- **M6 completion-regex anchor-fix (#38 interim mitigation) — MERGED** (PR #40, main tip `9bea4ce`).
  Anchored the 13-phrase regex to the whole/essential message (substring bug fixed); superseded by #39 below.
- **M6 #39: LLM-based completion + sufficiency detection — BUILT, PR open, awaiting operator review + merge.**
  The anchor-fix hit its ceiling immediately ("That works." answering a screen-size question — whole-message
  match, terminated mid-scope), and the robot-arm run showed the sufficiency gap. Now:
  `ConversationStateMachine.judgeCompletion(transcript)` (constructor-injected shared client, optional param)
  makes ONE small structured call per user turn → internal `{done, sufficient, missing?}` (schema in
  `shared/models/completion-judgment.ts` for layering; SCHEMA_BY_NAME anti-drift mirror lock; NOT part of the
  Requirements contract). Completion = done AND sufficient. `done && !sufficient` → **one prompt-back per
  interview**: the missing summary threads into `buildInterviewerPrompt(transcript, missing?)` (byte-identical
  without it); a repeated done is respected. **Deterministic overrides absolute:** `/done` (zero-LLM by
  construction) + exact `"generate it"` (`COMPLETION_OVERRIDE_RE`, the only regex left; #40 normalization
  retained) — bypass the LLM (call-count-0 asserted) and survive an outage; ANY judgment failure →
  `{done:false}` → keep interviewing (never falsely complete, never strand). The 13-phrase list is REMOVED
  (behavior change: "that's all"/"looks good"/"I'm done" are now LLM-judged, not instant). #40 table
  repurposed: 9 MUST-NOT as deterministic run() locks AND env-gated real-model NOT-done judgments (E2); plus
  E1 "That works.", E3 complete+comma-form, E4 robot-arm done-but-insufficient. NEED detection stays the M1
  keyword stand-in (out of scope). **PR closes #39 ONLY** — #38 is commented (superseded) and the operator
  closes it manually after live validation (a done+sufficient judgment still terminates without confirmation —
  a design decision to validate by conversing).

## Next
1. **Operator:** review + merge the #39 LLM-completion PR (merge-commit; closes **#39 only**), then validate
   live by conversing (`npm run cli`): the judgment quality (mid-interview affirmations no longer terminate),
   the prompt-back on insufficient-done, the +~1s per-turn latency, and the no-confirmation termination on
   done+sufficient — then close **#38 manually** if satisfied. With a key, run the E1–E4 judgment tests.
   #22 follow-ons still remain: **netlist rail identity** (rail-to-rail-short + wrong-rail-pull-up gaps) and,
   only if live testing shows input/logic conflation persists, the **Option 2 `inputVolts`** escalation
   (documented, not built).
2. Human-gated contract sweep: #26 / C1 eval scenario — a multi-peripheral / multi-count / multi-family /
   **multi-rail** scenario would regression-lock #17/#21/#30 and this increment (operator authors
   `evals/`; the loop must not); #28 / C3 LLM-client ADR, #29 / C4 doc reconciliation, #31 / C6 roadmap.
3. #35 (coverage/oracle disagreement on unrepresentable functions) and #25 (substitution class, incl. the
   rotary-encoder partial-substitution case) remain open observations for a future increment.
- **Optional follow-up (not chartered):** the coarse-`mcu`-category resolution debt (`mcu-queries.ts`).

## Blockers
- None.

## Known issues / deferred
- **Open defects / work-items: GitHub issues #21–#31 + #35 + #38/#39** (B1 #21 + B2 #22 = `safety` +
  `priority:high`; B5 #25 = the epic tracking B1/B2/B4; #35 = coverage/oracle disagreement, M6; **#39 = the
  LLM-based completion + sufficiency detection — BUILT this run, PR closes it on merge; #38 = premature
  completion — superseded by the #39 judgment (commented), the operator closes it manually after live
  validation** of the remaining design decision (done+sufficient terminates without confirmation)). #22's
  netlist rail-blind gaps (rail-to-rail short, wrong-rail pull-up) need netlist rail identity — deferred
  beyond the checks-only increment.
- 5 dev-only npm-audit advisories in the vitest/vite/esbuild toolchain (unchanged; none reachable in
  our flow — no Vitest UI server, no Vite dev server; Windows-specific items N/A in the Linux
  container; production deps clean). Fix requires a breaking `vitest@4` upgrade — a deferred
  maintenance increment, not silenced.
