# PROGRESS — Fabricius Engine
_Loop-writable working memory. Updated every run._

**Current state (2026-07-03): ALL chartered milestones CLOSED — M0 → M5** (M3's `{1.0, 1.0}` acceptance
was re-chartered into M4+M5 and is satisfied). **Last tag: `v0.3.0-m5`** (M5 closure, on `c461693`).
Post-M5 work is **operator-directed per increment**: the CLI conversation interface (PRs #14–#16,
`npm run cli`), the recommender honesty fixes (PR #17), and the **M6 milestone** — representational
honesty: vocabulary (PR #33, merged), MCU family→part resolution (PR #34, merged, main tip `6029866`),
and the power-model rail-awareness increment (this run, PR open). Live CLI testing surfaced observations
recorded to issues #24/#25 + new #35 (2026-07-03).
**Tracking surface: GitHub issues #18–#35** (source of truth for open defects/work-items, NOT this file).
Milestones: M6 (#21/#22/#25/#26/#30/#35) + Docs & contract sweep (#27/#28/#29/#31).

**Gate (RUN 2026-07-03 on `feat/m6-multirail-checks`, off main `6029866`, in-container — not assumed):**
`npm ci` ✓ → `lint` ✓ → `typecheck` ✓ → `test` **241 passed | 2 skipped, 35 files** ✓ → full eval
**9/9, suiteMean 1.000, 0 violations, gate=pass** ✓ (byte-identical — every eval JSON is single-rail, so
all three checks take the scalar fallback). (The 2 skips are the env-gated live-LLM integration tests —
they self-skip without `ANTHROPIC_API_KEY`; CI stays hermetic.)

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
- **M6 power-model rail-awareness (part of #22) — BUILT, PR open, awaiting operator review + merge.**
  **Schema + checks ONLY** (no interviewer, no netlist, no wiring). `supply` gains an optional
  `rails?: Array<{volts, name?}>` (additive; the old `{railVolts, source}` shape stays ajv-valid, so the
  34 locked eval JSONs are untouched). `constraint-supply-rail` now matches each part to SOME declared
  rail (the flattening fix); `led-resistor-value` returns **unknown** under multi-rail (the rail feeding
  the LED isn't determinable without netlist identity — honest, not a scalar guess); `constraint-battery`
  unchanged. **Byte-identical when `rails` absent** → eval 9/9. **Honest ceiling:** coverage-match (rails
  cover part voltages), NOT connection-match; the two netlist rail-blind gaps (rail-to-rail short,
  wrong-rail pull-up) are NOT closed — deferred netlist-rail-identity work. **#22 stays OPEN** —
  interviewer elicitation of multiple rails is the remaining follow-on.

## Next
1. **Operator:** review + merge the rail-awareness PR (merge-commit; **#22 stays OPEN**). Then the
   deferred #22 pieces: interviewer elicitation of multiple rails (a separate increment) and, further
   out, **netlist rail identity** (to close the rail-to-rail-short + wrong-rail-pull-up gaps — a netlist
   change, out of this shallow scope).
2. Human-gated contract sweep: #26 / C1 eval scenario — a multi-peripheral / multi-count / multi-family /
   **multi-rail** scenario would regression-lock #17/#21/#30 and this increment (operator authors
   `evals/`; the loop must not); #28 / C3 LLM-client ADR, #29 / C4 doc reconciliation, #31 / C6 roadmap.
3. #35 (coverage/oracle disagreement on unrepresentable functions) and #25 (substitution class, incl. the
   rotary-encoder partial-substitution case) remain open observations for a future increment.
- **Optional follow-up (not chartered):** the coarse-`mcu`-category resolution debt (`mcu-queries.ts`).

## Blockers
- None.

## Known issues / deferred
- **Open defects / work-items: GitHub issues #21–#31 + #35** (B1 #21 + B2 #22 = `safety` + `priority:high`;
  B5 #25 = the epic tracking B1/B2/B4; #35 = coverage/oracle disagreement, M6). #22's netlist rail-blind
  gaps (rail-to-rail short, wrong-rail pull-up) need netlist rail identity — deferred beyond this
  checks-only increment.
- 5 dev-only npm-audit advisories in the vitest/vite/esbuild toolchain (unchanged; none reachable in
  our flow — no Vitest UI server, no Vite dev server; Windows-specific items N/A in the Linux
  container; production deps clean). Fix requires a breaking `vitest@4` upgrade — a deferred
  maintenance increment, not silenced.
