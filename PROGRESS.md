# PROGRESS — Fabricius Engine
_Loop-writable working memory. Updated every run._

**Current state (2026-07-04): ALL chartered milestones CLOSED — M0 → M5** (M3's `{1.0, 1.0}` acceptance
was re-chartered into M4+M5 and is satisfied). **Last tag: `v0.3.0-m5`** (M5 closure, on `c461693`).
Post-M5 work is **operator-directed per increment**: the CLI conversation interface (PRs #14–#16,
`npm run cli`), the recommender honesty fixes (PR #17), and the **M6 milestone** — representational
honesty: vocabulary (PR #33, merged), MCU family→part resolution (PR #34, merged), power-model
rail-awareness — schema + checks (PR #36, merged), interviewer + extraction rail-awareness — input-vs-logic
voltage (PR #37, merged, main tip `a4b3491`), and the completion-regex anchor-fix — interim mitigation for the
#38 premature-completion bug (this run, PR open). Live CLI testing surfaced observations #24/#25/#35, the
premature-completion bug #38, and its long-term fix #39 (2026-07-04).
**Tracking surface: GitHub issues #18–#35** (source of truth for open defects/work-items, NOT this file).
Milestones: M6 (#21/#22/#25/#26/#30/#35) + Docs & contract sweep (#27/#28/#29/#31).

**Gate (RUN 2026-07-04 on `feat/m6-completion-anchor-fix`, off main `a4b3491`, in-container — not assumed):**
`npm ci` ✓ → `lint` ✓ → `typecheck` ✓ → `test` **258 passed | 5 skipped, 36 files** ✓ → full eval
**9/9, suiteMean 1.000, 0 violations, gate=pass** ✓ (completion detection is NOT on the eval path — the
`ConversationStateMachine` is never invoked by the eval runner). Deterministic passes 244→258 (+14: a 9-case
MUST-NOT / 5-case MUST-complete completion table; the MUST-NOT cases are the staged red-then-green); env-gated
skips unchanged at 5.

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
- **M6 completion-regex anchor-fix (interim mitigation for #38) — BUILT, PR open, awaiting operator review +
  merge.** Fixes premature interview termination: `COMPLETION_RE` was applied **unanchored**, so any of the 13
  phrases matching as a **substring** of a longer answer terminated (`"three sounds good"` → `"sounds good"`).
  Narrow fix in `conversation-state-machine.ts` only — re-anchored `/\b(…)\b/i` → `/^(…)$/i` (phrase list
  **byte-identical**) + `isCompletionSignal` normalizes the turn (trim surrounding whitespace/punctuation,
  internal apostrophes kept) then full-matches. New table: 9 MUST-NOT mid-interview answers + 5 MUST-complete
  whole-message signals; 3 intent-preserving updates to existing tests that only passed via the bug (incl. the
  absorbing-state split — a whole-message completion turn can no longer also carry a need keyword).
  `interview.ts` untouched (`/done` survives). **This is the INTERIM MITIGATION — #38 STAYS OPEN** for the
  phrase-conflation + no-confirmation faults, resolved by the LLM-based fix in **#39** (supersedes the regex).

## Next
1. **Operator:** review + merge the completion anchor-fix PR (merge-commit; **interim mitigation — #38 stays
   OPEN**). Human-gated long-term follow-on: **#39** (LLM-based completion + sufficiency detection —
   supersedes the keyword regex). #22 follow-ons still remain: **netlist rail identity** (rail-to-rail-short +
   wrong-rail-pull-up gaps — a netlist change) and, only if live testing shows the model still conflates
   input/logic, the **Option 2 `inputVolts` schema field** escalation (documented, not built). The un-gateable
   interviewer prompt (PR #37) is best validated by conversing (`npm run cli` with a key; run E1–E3).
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
  `priority:high`; B5 #25 = the epic tracking B1/B2/B4; #35 = coverage/oracle disagreement, M6; **#38 =
  premature interview completion — the anchor-fix this run is the interim mitigation, #38 stays OPEN for the
  phrase-conflation + no-confirmation faults; #39 = the LLM-based completion + sufficiency detection that
  supersedes the keyword regex**). #22's netlist rail-blind gaps (rail-to-rail short, wrong-rail pull-up) need
  netlist rail identity — deferred beyond the checks-only increment.
- 5 dev-only npm-audit advisories in the vitest/vite/esbuild toolchain (unchanged; none reachable in
  our flow — no Vitest UI server, no Vite dev server; Windows-specific items N/A in the Linux
  container; production deps clean). Fix requires a breaking `vitest@4` upgrade — a deferred
  maintenance increment, not silenced.
