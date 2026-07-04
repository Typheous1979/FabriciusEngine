# PROGRESS — Fabricius Engine
_Loop-writable working memory. Updated every run._

**Current state (2026-07-04): ALL chartered milestones CLOSED — M0 → M5** (M3's `{1.0, 1.0}` acceptance
was re-chartered into M4+M5 and is satisfied). **Last tag: `v0.3.0-m5`** (M5 closure, on `c461693`).
Post-M5 work is **operator-directed per increment**: the CLI conversation interface (PRs #14–#16,
`npm run cli`), the recommender honesty fixes (PR #17), and the **M6 milestone** — representational
honesty: vocabulary (PR #33), MCU family→part resolution (PR #34), power-model rail-awareness — schema +
checks (PR #36), interviewer + extraction rail-awareness — input-vs-logic voltage (PR #37), the
completion-regex anchor-fix (PR #40), LLM-based completion + sufficiency detection (PR #41, merged;
**#38 + #39 CLOSED** after the operator's live validation), #42 Part 1 — part-class function tags
(PR #43, merged), #42 Part 2a — the io-consumption audit, coverage-side only (PR #44, merged, main tip
`c822456`; **#42 OPEN** — reopened after an accidental keyword-close at merge, awaiting the operator's
live validation; **Part 2b DEFERRED gated on #24**), and **the #35 fix — jobFitness treats unmapped tags
as violated with a family-aware MCU-intrinsic carve-out, coverage folds intrinsic tags** (this run, PR
open, Fixes #35). Live CLI testing surfaced observations #24/#25/#35, the premature-completion bug #38
(closed), and the #42 coverage blind spot (robot-arm run, 2026-07-04).
**Tracking surface: GitHub issues #18–#42** (source of truth for open defects/work-items, NOT this file).
Milestones: M6 (#21/#22/#25/#26/#30/#35/#42) + Docs & contract sweep (#27/#28/#29/#31).

**Gate (RUN 2026-07-04 on `fix/m6-job-fitness-unmapped`, off main `c822456`, in-container — not assumed):**
`npm ci` ✓ → `lint` ✓ → `typecheck` ✓ → `test` **312 passed | 20 skipped, 39 files** ✓ → full eval
**9/9, suiteMean 1.000, 0 violations, gate=pass** ✓ — per-scenario S/V/U byte-identical and the
expectRules drift check silent (all 9 scenarios have ≥1 mapped function so the widened predicate agrees
with the old one everywhere; zero scenarios carry unmapped/intrinsic tags; detail strings are read nowhere
in src/evals). Deterministic passes 301→312 (+11: family-aware carve-out cases incl. atmega+wifi violated,
the split-wording locks, the only-unmapped applicability case, the disjointness invariant, and the three
e2e surface-agreement cases); **skips stay 20**. Staged red at BOTH levels: TS2305/TS2339 compile errors
(missing MCU_INTRINSIC_TAGS export/shape) + 12 runtime failures before the source change.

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
- **M6 #39: LLM-based completion + sufficiency detection — MERGED** (PR #41, main tip `5f929f5`; **#39
  closed by the merge, #38 closed after the operator's live validation** — mid-interview affirmations no
  longer terminate, the robot-arm case gets a full interview, done+sufficient-terminates is accepted design).
  `ConversationStateMachine.judgeCompletion(transcript)` (constructor-injected shared client) makes ONE small
  structured call per user turn → internal `{done, sufficient, missing?}`; completion = done AND sufficient;
  one sufficiency prompt-back per interview; deterministic overrides absolute (`/done` + exact `"generate it"`,
  zero-LLM, outage-proof); any judgment failure → `{done:false}` (never falsely complete, never strand).
- **M6 #42 Part 1: part-class function tags — MERGED** (PR #43, main tip `c936b36`). 4 new FUNCTION_TAGS
  (`potentiometer`, `rotary-encoder`, `speaker`, `audio-amplifier` — all observed degradations), each a
  deliberately FIXTURELESS category (the #33 strip pattern) with dual surfacing (coverage line +
  job-fitness violation); `buildExtractionPrompt` gained the parts/function-tag guidance (parts MUST become
  tags; io counts never substitute).
- **M6 #42 Part 2a: the io-consumption audit, COVERAGE-SIDE ONLY — BUILT this run, PR open
  (reference-only).** The backstop for requirements that STILL arrive only as io counts. NEW
  `src/shared/models/io-consumption.ts` holds the audit's whole vocabulary AND the pure audit function
  (`auditUnaccountedIo`) — single-source so Part 2b's future oracle rule imports the SAME function
  (walk-parity structural, the #35 lesson): `AUDITED_IO_FIELDS` (digitalIn/digitalOut/analogIn/pwmOut/spi;
  **i2c exempt** — own rule pullup-present, #17 presence-not-count, gi-i2c-golden's device-less shape;
  **uart exempt** via `MCU_INTRINSIC_IO`), `CATEGORY_IO_CONSUMPTION` (per-category per-unit consumption ×
  BOM quantity; `mcu`/`resistor` absent-by-design — support never consumes; `speaker` explicit-empty —
  the amp is the MCU-facing consumer). **Zero-vs-nonzero only** (flag declared>0/accounted-0; robust to
  #24 confabulation + benign over-provisioning). **Tag-fold dedup:** a field explained by an unfulfilled
  MAPPED tag's coverage line does not double-report (composed FUNCTION_ALLOWED_CATEGORIES ×
  CATEGORY_IO_CONSUMPTION — the pots case folds; UNMAPPED tags can't fold — the documented doubled
  residual, self-heals on future mappings). Surfaces as `RecommendationResult.unaccountedIo` under the new
  `UNACCOUNTED_IO_HEADING` ("Declared connections nothing in this list uses:") in render-text + the web
  ArtifactView — counts stated as DECLARED, never asserted (#24). Audit call sits in select()'s coverage
  region (data-consuming; zero selection-logic change). **Part 2b (the SCORED oracle rule) is DEFERRED,
  gated on #24** (perpetual-unknown = false assurance, rule.ts:74-78) and eval-coupled (an oracle rule
  needs operator expectRules edits in locked evals/ — the runner fails on EXTRA applicable rules).
  **MERGED** (PR #44, main tip `c822456`). **#42 OPEN** — auto-closed at merge by closing-keyword prose in
  the PR body ("the operator closes #42 manually…"), reopened immediately with an explanatory comment;
  awaiting the operator's live validation of the bypass case. New PR-body discipline: no closing verb
  adjacent to any issue number except an intended closure, enforced by a grep self-check before submission.
- **M6 #35 fix: jobFitness treats unmapped tags as violated; family-aware MCU-intrinsic carve-out;
  coverage folds intrinsic tags — BUILT this run, PR open (Fixes #35).** Three coordinated edits + the
  fold: (1) `job-fitness.ts` quantifies over ALL requested tags — unmapped non-intrinsic → violated (the
  oracle now agrees with the coverage surface); mapped-partless unchanged; SPLIT violated detail mirrors
  coverage's two reasons (`no part fulfills: motor-servo (no category in the catalog), display-lcd (no
  part in its category)`); satisfied detail: "every requested function is covered by a selected part
  category or provided by the MCU itself". (2) `rule.ts` predicate widened `hasMappedFunction` →
  `hasFunction` (an only-unmapped design RUNS the rule). (3) NEW `MCU_INTRINSIC_TAGS` in part-category.ts —
  **FAMILY-AWARE**: `{wifi/ble: {providedBy: ['esp32'], reason}}` + the shared `mcuIntrinsicReason(tag,
  family)` helper both walks import (drift impossible); atmega/none/other + wifi → violated "(no category
  in the catalog)" — a cautious flag beats a false capability assurance; disjointness invariant test locks
  carve-out∩mapped = ∅. (4) The coverage walk skips tags intrinsic FOR THE SELECTED FAMILY (nothing is
  missing — not an omission), so esp32+wifi shows NO coverage line AND a satisfied check; atmega+wifi shows
  the coverage line AND a violated check — **the two surfaces agree in every case** (e2e-locked).

## Next
1. **Operator:** review + merge the #35 PR (merge-commit; closes #35 via "Fixes #35"), then live-validate
   the Part 2a bypass case (`npm run cli`): an io count with no tag must surface the "Declared connections
   nothing in this list uses:" line; the tagged pots shape must fold. Optionally also eyeball the #35
   surfaces live (esp32+wifi: no coverage line, check met; a servo request: coverage line + check not
   met). Then close **#42 manually**. With a key, the Part 1 E4–E6 extraction tests remain runnable.
2. **#42 Part 2b (DEFERRED, operator-gated):** the scored oracle rule — gated on **#24** (io counts need a
   trustable/undetermined state; a rule over always-potentially-confabulated input is perpetual-unknown =
   false assurance) and eval-coupled (operator `expectRules` edits in 3–5 locked scenarios). Recorded on
   #42 + cross-referenced on #24 at PR time.
3. #22 follow-ons: **netlist rail identity** (rail-to-rail-short + wrong-rail-pull-up gaps) and, only if
   live testing shows input/logic conflation persists, the **Option 2 `inputVolts`** escalation (documented,
   not built).
4. Human-gated contract sweep: #26 / C1 eval scenario — a multi-peripheral / multi-count / multi-family /
   **multi-rail** scenario would regression-lock #17/#21/#30 and the recent increments (operator authors
   `evals/`; the loop must not); #28 / C3 LLM-client ADR, #29 / C4 doc reconciliation, #31 / C6 roadmap.
5. **#35 — FIXED this run (PR open, closes on merge):** the quantification asymmetry is gone; both walks
   consult the same family-aware tables. #25 (substitution class) remains the open epic.
- **Optional follow-up (not chartered):** the coarse-`mcu`-category resolution debt (`mcu-queries.ts`).

## Blockers
- None.

## Known issues / deferred
- **Open defects / work-items: GitHub issues #21–#31 + #35 + #42** (B1 #21 + B2 #22 = `safety` +
  `priority:high`; B5 #25 = the epic tracking B1/B2/B4; **#35 = FIXED this run — closes when the PR
  merges** (jobFitness unmapped→violated + family-aware intrinsic carve-out + coverage fold);
  **#42 = the coverage blind spot: Parts 1 + 2a MERGED (PRs #43/#44); Part 2b DEFERRED gated on #24;
  OPEN (reopened after an accidental keyword-close) until the operator live-validates the bypass case.**
  #38/#39 CLOSED 2026-07-04 after live validation of the #41 LLM judgment). #22's netlist rail-blind gaps
  (rail-to-rail short, wrong-rail pull-up) need netlist rail identity — deferred beyond the checks-only
  increment.
- 5 dev-only npm-audit advisories in the vitest/vite/esbuild toolchain (unchanged; none reachable in
  our flow — no Vitest UI server, no Vite dev server; Windows-specific items N/A in the Linux
  container; production deps clean). Fix requires a breaking `vitest@4` upgrade — a deferred
  maintenance increment, not silenced.
