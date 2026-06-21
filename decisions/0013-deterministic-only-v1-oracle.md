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
- The judge implementation is removed from the tree; ADR-0007 is retained (superseded-for-v1) as the
  architecture record, recoverable from git for the post-v1 milestone.
