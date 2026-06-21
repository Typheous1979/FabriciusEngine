# M2 oracle-redesign — contract diffs (operator commits these)

_Loop-drafted, **not** committed by the loop (these target write-locked files). Apply + commit each,
then the loop proceeds with redesign increment 4 (delete the judge). Source: the approved plan
`~/.claude/plans/plan-mode-draft-crispy-rose.md` §5. Drafted 2026-06-21._

Apply in this order. Each block is **REPLACE … WITH …** against the current file text, or a NEW file.

---

## 1. NEW FILE — `decisions/0013-deterministic-only-v1-oracle.md`

```markdown
# ADR-0013: v1 oracle is deterministic-only (rules-as-the-unit); LLM-judge deferred
Status: Accepted (2026-06-21)
Supersedes (for v1): the LLM-judge tier of ADR-0004 and all of ADR-0007.

## Context
The original oracle (SPEC §5, evals/README) made a per-scenario, citation-grounded LLM-judge rubric the
unit of "appropriateness" validation, gated by (a) a human verifying every citation and (b) judge
calibration. Two problems for a single, non-EE operator: per-citation verification does not scale, and
appropriateness judgment requires electronics expertise the operator lacks. ADR-0004 already named
LLM-judge circularity as the project's top risk.

## Decision
For v1 the oracle is **deterministic only**:
1. **The validation unit is the deterministic RULE** (~10, fixed; see SPEC §5 / evals/README), not a
   per-scenario cited assertion. Each rule is a pure
   `(Requirements, BOM, Netlist, resolvedParts) -> {satisfied | violated | unknown}`. Scenarios may
   declare applicable rules; rules also self-scope via an `applies()` predicate.
2. **The LLM-judge appropriateness tier is CUT from v1** and deferred to a post-v1 milestone (which adds
   a one-time expert review then, not now). No judge runs in v1 — in CI or otherwise.
3. **Integrity = the negative-control mutator (NCFR):** a rule is trusted when it provably PASSES
   known-good and FAILS known-broken circuits. Targeted controls prove per-rule soundness; **non-targeted
   controls** (mutations whose target rule is undeclared) probe rule-set completeness. Runs in CI, no
   human in the loop.
4. **Citations become OPTIONAL audit metadata on a rule**, never a gate.
5. **The single human gate is a one-time, plain-English ratification of the rule statements** (and any
   new rule when added) — no EE expertise, no per-scenario work.
6. **ε is redefined** (see ADR-0009): the recommender is pinned to temp 0 for eval runs, so eval scoring
   is fully deterministic; ε = 0 (or a tiny guard strictly < the suite quantum `1/N_scenarios`).
7. **M3 stall-detection uses a continuous SECONDARY signal (forward-note).** Because v1 scenario scores
   are binary {0, 1.0} (any-violation hard-caps), a recommender that reduces violations *within* a
   scenario (e.g. 3 → 1 decided-violations) produces **zero** suite-score delta — the scenario stays at 0
   until the *last* violation clears. The binary gate score is therefore **blind to within-scenario
   progress** and would trigger a **false stall** (ADR-0009) while the recommender is genuinely
   improving. So M3 stall-detection consumes a **continuous secondary signal = the total decided-
   violation count across the suite** (monotone-decreasing as the recommender improves): a run counts as
   progress if the aggregate gate score RISES **or** the total decided-violation count FALLS. The
   **gate/pass score itself stays binary {0, 1.0}** — the secondary signal is for stall-detection ONLY,
   never for the pass/fail gate.

## Consequences
- The non-EE operator's only ongoing duty is verifying that written rule statements read correctly —
  never circuit judgment.
- **M3 must record, per run, the total decided-violation count alongside the aggregate score** (ADR-0009)
  so within-scenario progress is visible to stall-detection and a false stall is avoided.
- **Cost (accepted): appropriateness / fitness-for-purpose beyond category-presence is unscored in v1.**
  A design can pass every deterministic rule and still be unfit (an electrically-valid but over-specced
  or stylistically poor choice). Consistent with SPEC §1 "v1 output is an *unverified suggestion*." The
  job-fitness rule + non-targeted controls shrink, but do not close, this gap (plan §10).
- **NCFR proves rule soundness, not completeness** — the mutator is derived from the rules, so it can
  read 100% while the rule set misses defect classes the plain-English review (auditing what exists, not
  what is absent) also cannot surface. This is the redesign's load-bearing risk, accepted for v1.
- The judge implementation is removed from the tree; ADR-0007 is retained (superseded-for-v1) as the
  architecture record, recoverable from git for the post-v1 milestone.
```

---

## 2. `decisions/0004-deterministic-first-scoring.md`

**REPLACE** (in `## Decision`):
> The LLM-judge tier is reserved only for what cannot be checked mechanically.

**WITH:**
> **For v1 the LLM-judge tier is CUT entirely (ADR-0013): the oracle is deterministic-only, with the
> deterministic RULE as the validation unit.** Appropriateness judgment is deferred to a post-v1
> milestone.

**ADD** to `## Consequences`:
> - The maker-circularity risk this ADR names is **resolved for v1** by removing the judge tier
>   (ADR-0013); the accepted cost is that appropriateness goes unscored in v1 (SPEC §1 "unverified
>   suggestion").

(Optional: append to the Status line — `; Amended 2026-06-21 (ADR-0013)`.)

---

## 3. `decisions/0007-judge-config.md` — DO-NOT-IMPLEMENT banner

**REPLACE** the title + Status line:
> # ADR-0007: LLM-judge configuration
> Status: Accepted (2026-06-15)

**WITH:**
> # ADR-0007: LLM-judge configuration
>
> > ⚠️ **DO NOT IMPLEMENT IN V1 — superseded by ADR-0013, retained as post-v1 reference only.**
> > The LLM-judge tier is CUT from v1 (ADR-0013). The N=5 / temp-0.4 / variance config in the body below
> > is **NOT live guidance** and must not be built into v1; it is kept solely as the architecture record
> > for a future post-v1 appropriateness milestone.
>
> Status: Accepted (2026-06-15); Superseded for v1 by ADR-0013.

(The body — Context / Decision / Consequences — is retained verbatim as the post-v1 reference.)

---

## 4. `decisions/0008-generalization-within-margin.md`

**REPLACE** (in `## Decision`):
> **X = 0.10 (initial)**, to be revisited after M2 calibration once the score scale is real.

**WITH:**
> **X = 0.10 (initial)**, to be re-tuned after the first M3 runs. Note (ADR-0013): scenario scores are
> binary {0, 1.0} (any-violation hard-caps; unknown excluded), so the suite/archetype mean is
> **quantized at `1/N_scenarios_in_archetype`** — re-tune X against that quantum, not a rule count.

---

## 5. `decisions/0009-m3-halt-conditions.md`

**REPLACE** condition 1 in `## Decision`:
> 1. **Stall-detection:** N = 3 consecutive full-eval runs with aggregate-score gain ≤ ε (ε = the judge
>    noise floor measured in calibration, ADR-0007) → halt and hand back.

**WITH:**
> 1. **Stall-detection:** N = 3 consecutive full-eval runs with **no progress** → halt and hand back.
>    **ε (ADR-0013):** the recommender is pinned to temp 0 for eval runs, so eval scoring is fully
>    deterministic — a no-progress iteration yields aggregate-score delta **exactly 0**. Scenario scores
>    are binary {0, 1.0}, so the suite/archetype mean is quantized at `1/N_scenarios_in_archetype`;
>    **ε = 0** (or a tiny guard strictly < `1/N_archetype`). (The old "judge noise floor (ADR-0007)"
>    definition no longer applies — there is no judge and no jitter.) **Secondary signal (ADR-0013 §7):**
>    because the binary score hides within-scenario progress (3 → 1 decided-violations = zero score
>    delta = a **false stall**), "progress" means the aggregate score rises **OR** the suite's total
>    decided-violation count falls. The pass/fail gate stays binary {0, 1.0}; the violation count is for
>    stall-detection only.

**REPLACE** (in `## Consequences`):
> - N and ε are pinned/measured during M2.

**WITH:**
> - N is pinned; **ε = 0** under the deterministic temp-0 oracle (ADR-0013) — no calibration measurement
>   needed.

---

## 6. `SPEC.md`

**REPLACE** §5 tier 2 + the human-judgment paragraph:
> 2. **Semantic quality** (are the picks appropriate? is the wiring sensible?): no cheap unit test exists,
>    so quality is governed by the **evaluation harness** — golden scenarios scored by decomposed,
>    deterministic-first sub-checks plus a minimized LLM-judge tier, with rubrics grounded in documented
>    reference designs. See evals/README.md.
>
> Human judgment is reserved for exactly two places: authoring/validating rubrics against reference
> designs, and calibrating the judge. Everything else is governed by tests + the harness.

**WITH:**
> 2. **Semantic quality** (are the picks usable? is the wiring sound?): governed by the **evaluation
>    harness** as a set of **deterministic RULES** (graph/topology + decidable physics + requirement
>    checks + job-fitness; ~10, fixed), each returning {satisfied | violated | unknown}. **There is no
>    LLM-judge tier in v1** (ADR-0013) — appropriateness/fitness scoring beyond category-presence is
>    **out of v1 scope**, deferred to a post-v1 milestone (with a one-time expert review then). Rule
>    integrity is proven mechanically by the negative-control mutator (NCFR). See evals/README.md.
>
> Human judgment is reserved for exactly one place: a **one-time, plain-English ratification of the rule
> statements** (and any new rule when added) — never circuit judgment. Everything else is governed by
> tests + the harness.

**REPLACE** the eval-harness bullet in §6:
> - Eval harness exists, runs in CI, and passes its threshold on the golden set (including all
>   deterministic sub-checks).

**WITH:**
> - Eval harness exists, runs in CI, and passes its threshold on the golden set (all deterministic
>   rules; **no judge** — ADR-0013).

---

## 7. `evals/README.md`

**(a) REPLACE** the LLM-judge tier block:
> **LLM-judge tier (minimized):** only for what cannot be checked mechanically (e.g., "is this the
> *appropriate* sensor for the stated job?"), against rubric assertions each grounded in a **named
> reference design** (datasheet / Adafruit / SparkFun). A rubric assertion with **no citation is a hard
> failure of the harness**.

**WITH:**
> **No LLM-judge tier in v1 (ADR-0013):** the oracle is deterministic rules only; the deterministic RULE
> is the validation unit. Appropriateness scoring beyond category-presence is out of v1 scope (deferred
> post-v1). Citations are OPTIONAL audit metadata on a rule, not a gate. "Is this the appropriate part
> for the job?" is approximated deterministically by the **job-fitness** rule (each requested function
> tag has a BOM part of an allowed category — exact enum match, category-presence only).

**(b) REPLACE** the `## Judge config (ADR-0007)` block:
> ## Judge config (ADR-0007)
> temp ≈ 0.4, **N = 5** samples, aggregate by **mean** and report **variance**. Judge model + version
> pinned. The measured variance defines **ε** (the stall-detection noise floor — ADR-0009).

**WITH:**
> ## Determinism + ε (ADR-0013, ADR-0009)
> The recommender is pinned to temp 0 for eval runs, so eval scoring is fully deterministic. Scenario
> scores are binary {0, 1.0} (any-violation hard-caps; unknown excluded), so the suite mean is quantized
> at `1/N_scenarios`. **ε = 0** (or a tiny guard strictly < the suite quantum) — there is no judge and
> no jitter.

**(c) REPLACE** the `calibration` bullet in `## Scenario sets`:
> - **calibration** — for judge calibration; **MUST include deliberately-broken circuits as negative
>   controls** to prove the judge *fails* bad designs, not just passes good ones.

**WITH:**
> - **calibration** — known-good positives **+ deliberately-broken negative controls** (mutation-derived)
>   to prove the **rule set** *fails* bad designs, not just passes good ones (NCFR). Includes
>   **non-targeted** controls (target rule undeclared) to probe rule-set completeness, not just per-rule
>   soundness.

**(d) REPLACE** the `## Thresholds` block:
> ## Thresholds (set during M2 calibration — intentionally unset until the score scale exists)
> - Aggregate pass threshold: **TBD (M2).**
> - Generalization margin X: **0.10 initial** (ADR-0008), revisit post-M2.
> - Judge precision/recall targets on calibration incl. negatives: **TBD (M2).**

**WITH:**
> ## Thresholds (set during M2 — intentionally UNSET until the operator ratifies rules + authors scenarios)
> - Aggregate pass threshold: **TBD (M2).**
> - Generalization margin X: **0.10 initial** (ADR-0008), re-tune vs the suite quantum `1/N_scenarios`.
> - Rule integrity: **NCFR = 1 on targeted controls AND every known-good positive passes** (non-targeted
>   controls ≥ target). No judge precision/recall (ADR-0013).

**(e) REPLACE** the `## Layout` block:
> ## Layout
> - `scenarios/` — frozen `Requirements` inputs (golden + generalization).
> - `rubrics/` — assertions + reference-design citations.
> - `calibration/` — held-out judged set incl. negative controls.

**WITH:**
> ## Layout
> - `scenarios/` — frozen `Requirements` inputs (golden + generalization), optionally declaring applicable rules.
> - `rules/` — rule statements (the one-time human-ratified surface) + optional audit citations.
> - `calibration/` — known-good positives + mutation-derived negative controls (targeted + non-targeted).

**(f) Optional:** retitle `## Scoring model — deterministic-first (ADR-0004)` →
`## Scoring model — deterministic-only (ADR-0004, ADR-0013)`.

---

## 8. `ROADMAP.md`

**REPLACE** the M2 block:
> ## M2 — The oracle (eval harness)
> Decomposed deterministic-first scoring + minimized LLM-judge; three scenario sets by archetype coverage;
> judge per ADR-0007; calibration set includes deliberately-broken negative controls.
> **Accept:** runs in CI per cadence (smoke per-push, full nightly/on-demand); deterministic sub-checks
> crisp; judge precision/recall ≥ targets on the calibration set including negative controls; recommender
> NOT required to pass yet (gate wired, not green).

**WITH:**
> ## M2 — The oracle (eval harness)
> **Deterministic rules only (ADR-0013); no LLM-judge in v1.** ~10 fixed rules (graph/topology + decidable
> physics + requirement checks + job-fitness); scenario sets by archetype coverage; calibration set =
> known-good positives + mutation-derived negative controls (targeted + non-targeted).
> **Accept:** runs in CI per cadence (smoke per-push, full nightly/on-demand); rules crisp; the rule
> statements ratified once in plain English; **NCFR = 1 on targeted controls AND every known-good positive
> passes** (non-targeted controls ≥ target); recommender NOT required to pass yet (gate wired, not green).

**REPLACE** the M3 block:
> ## M3 — Recommender to threshold (semantic; bulk of loop-weeks)
> Iterate until the golden set passes. Halt on stall (ADR-0009) or the cost ceiling.
> **Accept:** full eval ≥ threshold; all deterministic sub-checks green on golden set; held-out
> generalization set ≥ threshold AND within margin X (ADR-0008); per-recommendation cost within budget.

**WITH:**
> ## M3 — Recommender to threshold (semantic; bulk of loop-weeks)
> Iterate until the golden set passes. Halt on stall (ADR-0009; ε = 0 under the temp-0 deterministic
> oracle) or the cost ceiling.
> **Accept:** full eval ≥ threshold; all deterministic **rules** green on golden set; held-out
> generalization set ≥ threshold AND within margin X (ADR-0008); per-recommendation cost within budget.

---

## After committing 1–8
The loop proceeds with redesign increment 4 (delete `src/evals/judge/*`, `judgeMean` threading,
`loadRubrics`/rubric plumbing, judge tests; `scoreScenario` deterministic-only) — code and contract then
agree. ADR-0007's body is preserved here-in-history; the deleted judge code is recoverable from the prior
M2 commits if the post-v1 milestone needs it.

---

## §10 amendment — post-NUL-fix structural-check triage (DRAFT for `decisions/0013`)

_Loop-drafted 2026-06-21; targets the write-locked `decisions/0013-deterministic-only-v1-oracle.md`
(operator commits). Apply as a single REPLACE/WITH against the Consequences section — it keeps the
existing NCFR bullet and appends the triage record below it._

**REPLACE** (the "NCFR proves rule soundness, not completeness" Consequences bullet, verbatim):

```
- **NCFR proves rule soundness, not completeness** — the mutator is derived from the rules, so it can
  read 100% while the rule set misses defect classes the plain-English review (auditing what exists, not
  what is absent) also cannot surface. This is the redesign's load-bearing risk, accepted for v1.
```

**WITH**:

```
- **NCFR proves rule soundness, not completeness** — the mutator is derived from the rules, so it can
  read 100% while the rule set misses defect classes the plain-English review (auditing what exists, not
  what is absent) also cannot surface. This is the redesign's load-bearing risk, accepted for v1.

### §10 — structural-check coverage triage (2026-06-21)
After the NUL-byte fix restored line-level diffability of `src/evals/checks/structural.ts` (it had been
silently committed as binary, defeating diff-level review through PRs #1–#2), the structural checks were
reviewed line by line. Three coverage points were found and triaged. **Stated plainly so "green" is not
read as more than it means: the `netlist-graph` rule certifies structural well-formedness + power/GND
short-freedom — NOT net-role correctness of signal pins, nor BOM-superset-freedom.**

1. **Power/GND short — FIXED (closed, not a limit).** `netlistGraph` now flags a net carrying both a
   `power`-role pin and a `GND`-role pin as `violated` ("power/GND short on net …"). This was a genuine
   correctness bug: a VCC↔GND short previously scored `satisfied`, because the floating-pin check verified
   only that power/GND pins were connected to *some* net, never that the net's role was compatible.
   Guarded by `tests/netlist-power-short.test.ts`.
2. **Floating non-power/GND pin — ACCEPTED v1 LIMIT (deliberate scope).** `netlistGraph` intentionally
   does NOT flag a declared `GPIO`/`signal` pin that is in no net: an unused/spare pin is legitimate, so
   flagging it would false-positive on correct designs. The floating-pin check is scoped to `power`/`GND`
   pins by design — not a gap to fix.
3. **Spurious BOM part — ACCEPTED v1 LIMIT (deferred).** `bomCompleteness` is intentionally one-directional
   (netlist→BOM): every netlist part must appear in the BOM, but a phantom BOM line used by no netlist
   component is not flagged. Low-harm (waste, not danger), and the same completeness-probe gap this §10
   already names. Deferred, not a v1 fix.

These three were found by line-level review of `structural.ts` only after the NUL fix restored
diffability; #1 was a genuine correctness bug (now fixed), #2 and #3 are accepted v1 scope. The
`netlist-graph` satisfied detail string was corrected to "no dangling refs; no floating power/GND pin;
no power/GND short" so the rule's own output stops overclaiming.
```
