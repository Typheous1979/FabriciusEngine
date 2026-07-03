# PROGRESS — Fabricius Engine
_Loop-writable working memory. Updated every run._

**Current state (2026-07-03): ALL chartered milestones CLOSED — M0 → M5** (M3's `{1.0, 1.0}` acceptance
was re-chartered into M4+M5 and is satisfied). **Last tag: `v0.3.0-m5`** (M5 closure, on `c461693`).
Post-M5 work is **operator-directed per increment**: the CLI conversation interface (PRs #14–#16,
`npm run cli`) and the recommender honesty fixes (PR #17). **Tip: `705b56f`** (PR #17 merge), tree
clean, synced with `origin/main`.
**Tracking surface: GitHub issues #18–#31** (created 2026-07-03) — the source of truth for open
defects and work-items (NOT this file, NOT `NOTES/`). Milestone assignment on those issues is the
operator's.

**Gate (RUN 2026-07-03 at `705b56f`, in-container — not assumed):** `npm ci` ✓ → `lint` ✓ →
`typecheck` ✓ → `test` **219 passed | 2 skipped, 32 files** ✓ → full eval **9/9, suiteMean 1.000,
0 violations, gate=pass** ✓. (The 2 skips are the env-gated live-LLM integration tests — they
self-skip without `ANTHROPIC_API_KEY`; CI stays hermetic.)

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
- **Nothing on the build lane.** The next build increment (vocabulary honesty, issue #21 lane) is
  accepted by the operator but NOT started — awaiting milestone assignment on #18–#31, then an
  operator-chartered plan-mode increment.

## Next
1. **Operator:** assign milestones to issues #18–#31.
2. **Operator charter, then loop build — vocabulary honesty increment (#21 / B1, elevated):** RTC (tag
   already exists — add category + fixture + template; I²C, template-only via `joinI2c`); LCD (new
   `display-lcd` tag + category + fixture + template; I²C, template-only); addressable strip
   (**tag + category ONLY** → today's silent substitution becomes an honest omission via the #17
   coverage layer; the real part + template is **gated on #22 / B2** power-model work). Not a
   `Part`-schema change; extraction enum changes are semantic → the full eval must run (expected 9/9
   unchanged — existing scenarios use existing tags).
3. **Operator, in parallel (priority:high — NOT deferred behind B1):** #22 / B2 power flattening —
   hardware-damage-class; a contract-level `supply`-schema design the operator authors. It is the
   unlock for finishing what B1 starts (the WS2812B part).
4. Then #30 / C5 MCU family → part resolution (unlocks non-ESP32 I²C wiring; natural checkpoint = live
   re-run of the operator's Arduino clock project).
5. Human-gated contract sweep: #26 / C1 eval scenario (operator authors `evals/`; the loop must not),
   #28 / C3 LLM-client ADR, #29 / C4 doc reconciliation (locked files), #31 / C6 post-v1 roadmap
   chartering.

## Blockers
- None.

## Known issues / deferred
- **Open defects / work-items: GitHub issues #21–#31** (B1 #21 + B2 #22 = `safety` + `priority:high`;
  B5 #25 = the epic tracking B1/B2/B4).
- 5 dev-only npm-audit advisories in the vitest/vite/esbuild toolchain (unchanged; none reachable in
  our flow — no Vitest UI server, no Vite dev server; Windows-specific items N/A in the Linux
  container; production deps clean). Fix requires a breaking `vitest@4` upgrade — a deferred
  maintenance increment, not silenced.
