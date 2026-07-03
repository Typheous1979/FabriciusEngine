# PROGRESS — Fabricius Engine
_Loop-writable working memory. Updated every run._

**Current state (2026-07-03): ALL chartered milestones CLOSED — M0 → M5** (M3's `{1.0, 1.0}` acceptance
was re-chartered into M4+M5 and is satisfied). **Last tag: `v0.3.0-m5`** (M5 closure, on `c461693`).
Post-M5 work is **operator-directed per increment**: the CLI conversation interface (PRs #14–#16,
`npm run cli`), the recommender honesty fixes (PR #17), and the **M6 milestone** — representational
honesty: vocabulary (PR #33, merged, tip `0170c50`: rtc + display-lcd served, strip honestly omitted)
and MCU family→part resolution (this increment, PR open).
**Tracking surface: GitHub issues #18–#31** (created 2026-07-03), milestones M6 (#21/#22/#25/#26/#30) +
Docs & contract sweep (#27/#28/#29/#31) assigned 2026-07-03 — the source of truth for open defects and
work-items (NOT this file, NOT `NOTES/`).

**Gate (RUN 2026-07-03 on `feat/m6-mcu-family`, off updated main `0170c50`, in-container — not
assumed):** `npm ci` ✓ → `lint` ✓ → `typecheck` ✓ → `test` **230 passed | 2 skipped, 34 files** ✓ →
full eval **9/9, suiteMean 1.000, 0 violations, gate=pass** ✓ (outcomes byte-identical — existing
scenarios are ESP32/3.3V, and MCU resolution is not on any peripheral-selection path). (The 2 skips are
the env-gated live-LLM integration tests — they self-skip without `ANTHROPIC_API_KEY`; CI stays hermetic.)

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
- **M6 vocabulary (#21) — MERGED (PR #33, tip `0170c50`).** rtc + display-lcd served template-only via
  the I²C bus seam; strip tag+category-only → honest coverage omission (real part gated on #22).
  `trivial-recommender.ts` was ZERO-touch. **#21 stays OPEN** — the substitution CLASS (out-of-vocabulary
  peripherals) is the epic #25.
- **M6 MCU family→part resolution (#30) — BUILT, PR open, awaiting operator review + merge.**
  `atmega328-arduino` → `ARDUINO-UNO-R3` (5V), `rp2040` → `RASPBERRY-PI-PICO` (3.3V) now resolve to real
  parts (were null MCU coverage lines), so a non-ESP32 project produces a **complete wired** artifact
  (MCU in BOM → I²C bus wired → pull-ups present). `MCU_QUERIES` **extracted** to
  `src/shared/models/mcu-queries.ts`; the recommender change is **import-only** (extraction was a clean
  lift). Honest voltages: RP2040 design fully clean; a 5V Uno with 3.3V I²C peripherals trips
  `constraint-supply-rail` — the multi-rail tension surfaced honestly and **flagged as #22, not resolved
  here**. The "mcu category too coarse to honor family" debt is deliberately untouched (flagged, not
  folded in).

## Next
1. **Operator:** review + merge the #30 PR (merge-commit); then live-verify via `npm run cli` — the
   Arduino clock now produces a **complete wired** artifact (Uno in BOM, I²C bus wired with pull-ups,
   LCD/RTC joined, strip an honest coverage line), **with** `constraint-supply-rail` honestly flagging
   the 3.3V-peripheral-vs-5V-rail mismatch as the #22 tension. An RP2040 variant is fully clean.
2. **Operator (priority:high):** #22 / B2 power flattening — hardware-damage-class; a contract-level
   `supply`-schema design the operator authors (blast-radius recon delivered 2026-07-03). Unlocks the
   WS2812B part (#21) AND resolves the Uno multi-rail tension surfaced by #30.
3. Human-gated contract sweep: #26 / C1 eval scenario — a multi-peripheral/multi-count/multi-family
   scenario would now regression-lock #17/#21/#30 (operator authors `evals/`; the loop must not);
   #28 / C3 LLM-client ADR, #29 / C4 doc reconciliation (locked files), #31 / C6 post-v1 roadmap.
- **Optional follow-up (not chartered):** the coarse-`mcu`-category resolution debt (making
  `searchByCategory('mcu')` family-aware) — noted in `mcu-queries.ts`; today MCU resolution stays a
  family-keyed free-text query, which is correct and sufficient.

## Blockers
- None.

## Known issues / deferred
- **Open defects / work-items: GitHub issues #21–#31** (B1 #21 + B2 #22 = `safety` + `priority:high`;
  B5 #25 = the epic tracking B1/B2/B4).
- 5 dev-only npm-audit advisories in the vitest/vite/esbuild toolchain (unchanged; none reachable in
  our flow — no Vitest UI server, no Vite dev server; Windows-specific items N/A in the Linux
  container; production deps clean). Fix requires a breaking `vitest@4` upgrade — a deferred
  maintenance increment, not silenced.
