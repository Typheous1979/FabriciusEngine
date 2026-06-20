# eval-proposals/ — loop-staged DRAFTS (NOT the oracle)

These files are **loop-generated drafts** for the M2 eval harness. They are **not authoritative** and
have **zero effect on any eval score**: the runner reads source-of-truth **only from `evals/`** and
never from here (asserted by a test). Regenerate with:

```
npx vite-node src/evals/proposals/cli.ts
```

## What's here
- `scenarios/` — frozen `Requirements` per ratified archetype (sensor-logger, gpio-indicator, i2c-oled,
  button-input, actuator-control, battery-sensor). `smoke: true` marks the per-push subset.
- `rubrics/` — judge "appropriateness" assertions. **Every assertion carries a `citation`** (source +
  url + locator + a specific, preferably quantitative, claim) and `"verified": false`. A compact
  `citationRef` string is included to ease promotion.
- `calibration/` — **negative controls**: known-good artifacts mechanically mutated to trip ONE check
  each (`targetCheckId`). Each is self-validated (the loop confirmed the target check is `violated`).

## Your promotion workflow (human-only; not the loop's job)
1. **Verify each citation** — open the `url`, go to the `locator`, confirm it states the `claim`. This is
   a *reading* task, not a circuit-design task. Prefer the quantitative claims (Ohm's law, Vf/If,
   operating voltage). Reject or fix any that don't check out.
2. **Promote** approved scenarios/rubrics/negatives into the write-locked `evals/`
   (`evals/scenarios|rubrics|calibration/`), converting each rubric assertion to the runtime shape
   `{ id, statement, citationRef }` (the `citationRef` field is already provided). The loop **cannot**
   write `evals/` — promotion is your commit.
3. **Pin the judge** (model + version, from a different model family than the maker) and run
   `eval:calibrate` with `FABRICIUS_ENABLE_PINNED_JUDGE=1` in a human session; record precision/recall +
   ε; set `evals/thresholds.json`. That calibration sign-off is what turns the wired gate green.

⚠️ The citations were drafted by the build loop and **must be human-verified** before promotion.
