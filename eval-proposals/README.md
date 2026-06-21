# eval-proposals/ — loop-staged DRAFTS (NOT the oracle)

Loop-generated drafts for the M2 eval harness (deterministic-only; **no judge** — ADR-0013). They are
**not authoritative** and have **zero effect on any score**: the runner reads source-of-truth **only
from `evals/`**, never here (asserted by a test). Regenerate with:

```
npx vite-node src/evals/proposals/cli.ts
```

## What's here
- `rules.json` — the **one-time human-review surface**: every scored rule's plain-English statement,
  with an **optional** `citation` (audit metadata) on the few rules with a clean external grounding
  (`verified: false` until you check it). This replaces per-scenario cited rubrics.
- `scenarios/` — frozen `Requirements` per ratified archetype, each with `expectRules` (the rules
  expected to apply to its recommended artifact). `smoke: true` marks the per-push subset.
- `calibration/` — **negative controls**: known-good artifacts mechanically mutated to trip ONE check
  each (`targetCheckId`); self-validated (the mutation *causes* the violation — baseline was clean).

## Your promotion workflow (human-only; no EE expertise)
1. **Ratify the rule statements** (`rules.json`) — read each plain-English statement once and confirm it
   reads correctly; for the few with a `citation`, open the `url`/`locator` and confirm it states the
   `claim`. This is the *only* recurring human gate.
2. **Promote** approved rule statements, scenarios (with `expectRules`), and negative controls into the
   write-locked `evals/{rules,scenarios,calibration}/` (the loop cannot write `evals/`; promotion is
   your commit).
3. **Set deterministic thresholds** in `evals/thresholds.json` and confirm rule integrity (NCFR = 1 on
   targeted controls AND every known-good positive passes; non-targeted completeness probe ≥ target).
   That sign-off turns the wired gate green. **No judge, no calibration-model pinning.**

⚠️ Draft caveat: for archetypes the v1 recommender cannot yet satisfy (button / OLED / relay), the
golden artifact may itself fail `job-fitness` (no matching fixture exists yet — M3/M4). The scenario is
still valid; the recommender will satisfy it later.
