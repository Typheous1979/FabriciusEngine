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

**Gate (RUN 2026-07-03 on `feat/m6-vocab-rtc-lcd-strip`, in-container — not assumed):** `npm ci` ✓ →
`lint` ✓ → `typecheck` ✓ → `test` **225 passed | 2 skipped, 33 files** ✓ → full eval **9/9, suiteMean
1.000, 0 violations, gate=pass** ✓ (outcomes unchanged — no existing scenario touches the new tags).
(The 2 skips are the env-gated live-LLM integration tests — they self-skip without
`ANTHROPIC_API_KEY`; CI stays hermetic.)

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
- **Vocabulary honesty increment (#21 / B1, M6) — BUILT, PR open, awaiting operator review + merge.**
  rtc + display-lcd served template-only via the I²C bus seam (fixture + category + template each;
  **`trivial-recommender.ts` at ZERO changes** — the M5 data+template property held);
  addressable-led-strip is tag + category ONLY → honest coverage omission (its real part is gated on
  #22). **#21 stays OPEN after merge** — the substitution CLASS (out-of-vocabulary peripherals) is #25.
  Milestones assigned 2026-07-03: M6 = #21/#22/#25/#26/#30; Docs & contract sweep = #27/#28/#29/#31.

## Next
1. **Operator:** review + merge the #21 vocabulary PR (merge-commit; **#21 stays OPEN** — class root =
   #25); then live-verify via `npm run cli` — LCD → a real `LCD1602-I2C` line, RTC → `DS3231-MOD`,
   strip → an honest coverage line. KNOWN partial state on the Arduino run: the atmega MCU stays a
   coverage line and the I²C bus stays unwired (MCU-gated), so `pullup-present` honestly reads "not
   met" — expected, not a regression; the full bus shows on an ESP32 variant. #30 completes the story.
2. **Operator, in parallel (priority:high — NOT deferred behind B1):** #22 / B2 power flattening —
   hardware-damage-class; a contract-level `supply`-schema design the operator authors (blast-radius
   recon delivered 2026-07-03). It is the unlock for finishing what B1 starts (the WS2812B part).
3. Then #30 / C5 MCU family → part resolution (unlocks non-ESP32 I²C wiring; natural checkpoint = live
   re-run of the operator's Arduino clock project).
4. Human-gated contract sweep: #26 / C1 eval scenario (operator authors `evals/`; the loop must not),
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
