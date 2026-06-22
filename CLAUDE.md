# CLAUDE.md — Fabricius Engine

Operating instructions for autonomous build loops **and** human contributors. Auto-loaded by Claude Code
each session. This is the **autonomy policy of record** (ADR-0012). Companion contract files: SPEC.md,
ARCHITECTURE.md, ROADMAP.md, decisions/, evals/README.md. Loop state: PROGRESS.md, JOURNAL.md.

## Commands (the contract — the scaffold MUST implement these script names)
- Install: `npm ci`
- Lint: `npm run lint`
- Typecheck: `npm run typecheck`
- Unit tests: `npm test`
- Eval (smoke subset, per-push): `npm run eval:smoke`
- Eval (full set, nightly/on-demand): `npm run eval`
- Eval (judge calibration report): `npm run eval:calibrate`

## Verification environment (the canonical gate)
The gate of record runs **inside the devcontainer** (`.devcontainer/`, Node 24 LTS — matches `.nvmrc`
and `engines`). **"Green" means green in the container:**
`npm ci` → `npm run lint` → `npm run typecheck` → `npm test`.
Build/open instructions: README.md. GitHub Actions (`.github/workflows/ci.yml`) is a **redundant** push
check, NOT the gate of record (host installs of Node/gh are not required or trusted for verification).

## Coding standards
- TypeScript strict mode; no `any` in committed code (use `unknown` + narrowing).
- Each module stays behind its interface (ARCHITECTURE.md); no cross-module reach-through.
- Small, focused files; a file doing too much is a smell.
- Deterministic unit tests; **no network in unit tests or CI** (fixtures only).

## Definition of done (per increment)
- New behavior covered by a failing-then-passing test.
- `lint` + `typecheck` + `test` green **inside the devcontainer** (the canonical gate above).
- If semantic behavior changed: relevant eval sub-checks run and not regressed.
- PROGRESS.md updated; JOURNAL.md appended.

## Autonomy policy

### Run UNATTENDED (green CI is a trustworthy oracle)
- Deterministic plumbing: data models, schema validators, interface contracts, fixture adapters,
  conversation state machine, search normalization (M0 / M1 / M4).
- Recommender iteration (M3) **once the M2 harness is calibrated**, under the cost/stall caps below.

### HARD-GATE — STOP and hand back to the human (the loop must NOT do these)
- Authoring or editing `evals/` — rubrics, scenarios, thresholds.
- Judge calibration sign-off (new judge model/version, drift recalibration).
- Choosing a provider or enabling ANY live/metered API call path (never in CI).
- Changing this autonomy policy or the cost caps.
- Merging to the release branch / tagging a v1 release.

### Cost & stop conditions
- Per increment: stop + checkpoint at ~30 turns OR ~300–500k tokens (whichever first); recalibrate to
  ~3× measured median after the first few increments.
- **M3 stall-detection (ADR-0009):** N=3 consecutive full-eval runs with no aggregate-score gain
  (> ε, where ε = the judge noise floor measured in calibration) → halt and hand back. This fires
  **before** the dollar ceiling, not instead of it.
- Per unattended run: a hard **dollar ceiling** (set from current per-token pricing of the maker model;
  record the figure in JOURNAL.md on each run).
- On ANY cap/stall: stop, write state to PROGRESS.md + JOURNAL.md, hand back. **Never silently continue.**

### Token budgets (track separately)
`loop-build` · `eval-harness` · `product-runtime`.
v1 (attended, single-operator) honors these by supervised operation under the per-increment cap; numeric per-budget instrumentation + the enforced dollar ceiling are deferred to the multi-user / unattended milestone (ADR-0015).

### Model tiers
Maker on a cheaper model (Sonnet/Haiku). Reserve the strongest model for planning and the verifier/judge.

### Secrets
Fixtures / sandbox keys only. Live credentials are **never** exposed to unattended runs or CI.

## How to resume
Read PROGRESS.md (current milestone, next step, blockers), then the top of JOURNAL.md (last increment +
handoff note), then ROADMAP.md for the current milestone's acceptance criteria.
