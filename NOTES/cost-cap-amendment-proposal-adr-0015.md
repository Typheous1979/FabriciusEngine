# PROPOSAL (DRAFT, for operator review) — Cost-cap amendment: attended operation is v1's cost control; numeric per-budget instrumentation deferred to the multi-user milestone

_Status: DRAFT in NOTES/. Nothing applied, nothing committed. The cost-cap scope is HARD-GATE (human-only,_
_ADR-0011 §Consequences / CLAUDE.md). This file is the review surface; on authorization the doc edits are_
_applied via the lift-lock protocol and the operator commit-authorizes. ADR number 0015 = next free_
_(highest committed is 0014)._

Audit basis (read-only, this session): the three named token budgets (`loop-build`, `eval-harness`,
`product-runtime`) have **no numeric caps and no instrumentation**; ADR-0011's per-run dollar ceiling was
**never recorded as a figure** in any run; every JOURNAL spend note states the run was attended/supervised
and within the ~30-turn per-increment cap, with "no unattended metered run → no dollar-ceiling figure"; the
spend-note discipline itself **lapsed** for all 2026-06-21/-22 runs (M2-redesign → M5).

---

## 1. New ADR — draft text (proposed `decisions/0015-v1-attended-cost-control.md`)

```markdown
# ADR-0015: v1 cost control is attended operation; numeric per-budget instrumentation deferred to the multi-user milestone
Status: Proposed (2026-06-22) — DRAFT for operator review; not yet committed

## Context
ADR-0011 names three tracked token budgets (`loop-build`, `eval-harness`, `product-runtime`), a
~30-turn / ~300–500k-token per-increment cap, and a per-unattended-run dollar ceiling "derived from
current per-token pricing of the maker model (record the figure in JOURNAL.md each run)." A read-only
audit at M5-closure found:
- No numeric cap is defined per budget; the three are listed only as names to track separately.
- No instrumentation measures actual token usage against any budget (no metering in `src/`, CI, or docs).
- The per-run dollar ceiling has never been recorded as a figure in any run.
- Every JOURNAL spend note attributes this to the run being attended/supervised and within the
  per-increment turn cap, and notes that the dollar ceiling is scoped to *unattended* runs (of which
  there were none). The spend-note discipline itself lapsed for the most recent runs (2026-06-21/-22).

v1 is, by SPEC §2, a "Single operator (the author), local machine, no accounts/auth/multi-tenancy"
product. In that operating mode the real, exercised cost control has been **supervised operation under
the per-increment turn cap** — a human watching each increment and stopping at ~30 turns — not numeric
per-budget metering. ADR-0011, read literally, implies v1 closure requires numeric per-budget caps +
recorded dollar figures; that implication does not match v1's attended, single-operator reality, and
building per-budget metering now would be instrumentation for a cost-scaling mode v1 does not have.

## Decision
1. **For v1 (single-operator, attended, local), cost control = supervised operation under the ~30-turn
   per-increment cap (ADR-0011), observed and honored.** "Within caps" for v1's operating mode is
   satisfied by **attendance + turn-observation**, not by numeric per-budget token metering. The
   per-increment turn cap remains the live control and the ADR-0009 stall guard remains in force.
2. **The ADR-0011 per-budget token figures and the per-run dollar ceiling were never numerically
   recorded because runs were attended and the dollar ceiling is scoped to unattended runs** — so for
   v1 this is "not-yet-applicable," not a missed obligation. We record this honestly rather than
   back-filling figures that were never measured.
3. **DEFERRED to the multi-user / unattended-operation milestone (post-v1):** (a) per-budget token
   instrumentation that measures actual usage against a number; (b) the dollar ceiling as an *enforced*
   number, not just a specified policy; (c) per-run spend recording in JOURNAL.md. These exist to bound
   cost when operation becomes **unattended** and cost **scales with users** — neither of which is true
   of v1.
4. **Hard prerequisite-gate.** This deferred instrumentation is a **prerequisite of multi-user
   exposure**: it MUST exist and be green before v1's "no accounts/auth/multi-tenancy" boundary (SPEC
   §2) is crossed — i.e. before any hosted, multi-tenant, or unattended-at-scale operation. The trigger
   is the operating-mode change (multi-tenancy / unattended-at-scale), not a calendar date or a named
   milestone the roadmap does not yet contain.
5. **Scope relationship to ADR-0011.** This supersedes only the *implication* that v1 closure requires
   numeric per-budget caps and recorded dollar figures. It does **not** rewrite ADR-0011: the
   per-increment cap, the model tiers, the stall/stop conditions, and the dollar-ceiling *policy* all
   stand unchanged; this ADR scopes *when* the numeric instrumentation is required (multi-user, not v1).

## Consequences
- v1 M5 closure does not block on building metering for a cost-scaling mode it does not have; the honest
  control (attendance + turn cap) is stated as such in SPEC §6, ROADMAP M5, and CLAUDE.md.
- A clear, enforceable gate now stands between v1 and multi-user: no unattended/multi-tenant exposure
  without the deferred instrumentation in place.
- Honesty cost recorded: the per-run spend-note discipline lapsed for the 2026-06-21/-22 runs; under
  this ADR that discipline is explicitly **deferred** (not silently dropped) until the multi-user
  milestone makes it load-bearing. Until then, attended turn-observation is the control of record.
- Changing these caps remains HARD-GATE (human-only), per ADR-0011 §Consequences.
```

---

## 2. SPEC.md §6 — proposed edit (old → new)

> ⚠️ **Honest flag:** SPEC §6 (lines 54–61) currently contains **no token-budget bullet** — the
> "instrumented and within caps" wording lives in **ROADMAP M5 Accept**, not SPEC §6. So this is an
> **ADDITION** of a new bullet, not a change to an existing line. If you would rather keep §6 silent on
> cost and handle the amendment only in ROADMAP (§3 below), **drop this edit** — ROADMAP alone is
> sufficient. Presented because you asked §6 to reflect the v1 cost control.

Append one bullet after the current last item (line 61, `- All tests green; clean rollback to any tagged release.`):

```
OLD (no cost/budget line exists in §6):
- All tests green; clean rollback to any tagged release.

NEW (add one bullet immediately after it):
- All tests green; clean rollback to any tagged release.
- Cost control: v1 runs **attended** (single operator, local) under the ~30-turn per-increment cap
  (ADR-0011); "within caps" is satisfied by supervised operation, not numeric per-budget metering.
  Per-budget token instrumentation + an enforced dollar ceiling are a **prerequisite of the multi-user /
  unattended milestone**, not of v1 (ADR-0015).
```

---

## 3. ROADMAP.md — proposed edits (old → new)

**(3a) M5 Accept — line 109** (drop the numeric-instrumentation demand for closure):

```
OLD:
**Accept:** the SPEC §6 checklist all green; three token budgets instrumented and within caps; rollback

NEW:
**Accept:** the SPEC §6 checklist all green; the three token budgets honored via attended operation under
the ~30-turn per-increment cap (numeric per-budget instrumentation deferred to the multi-user milestone —
ADR-0015); rollback
```

**(3b) M5 Status — lines 53–55** (align the "remaining to close" list with the amended Accept):

```
OLD:
is now satisfied **at the eval-gate level**. Remaining to CLOSE the M5 milestone (beyond the eval gate,
per M5 Accept): the SPEC §6 v1-"done" checklist, the three token budgets instrumented + within caps, and
a rollback drill.

NEW:
is now satisfied **at the eval-gate level**. Remaining to CLOSE the M5 milestone (beyond the eval gate,
per M5 Accept): the SPEC §6 v1-"done" checklist and a rollback drill. (The three token budgets are
honored by **attended operation** under the ~30-turn per-increment cap; numeric per-budget instrumentation
is **deferred to the multi-user milestone** — ADR-0015.)
```

---

## 4. CLAUDE.md — proposed one-line pointer (old → new)

Under the token-budgets block (lines 59–60), add one pointer line:

```
OLD:
### Token budgets (track separately)
`loop-build` · `eval-harness` · `product-runtime`.

NEW:
### Token budgets (track separately)
`loop-build` · `eval-harness` · `product-runtime`.
v1 (attended, single-operator) honors these by supervised operation under the per-increment cap; numeric per-budget instrumentation + the enforced dollar ceiling are deferred to the multi-user / unattended milestone (ADR-0015).
```

---

## 5. JOURNAL.md — proposed entry (loop-writable; DRAFT, ready to apply on authorization — NOT yet applied)

To be prepended at the top of JOURNAL.md (matching the existing reverse-chronological, `## <date> — <title>` style):

```
## 2026-06-22 — Cost-cap amendment: attended operation is v1's cost control; numeric instrumentation deferred to multi-user (ADR-0015 proposed)
- **Decision (operator-gated, drafted in NOTES/cost-cap-amendment-proposal-adr-0015.md):** v1
  (single-operator, attended, local) cost control = supervised operation under the ~30-turn per-increment
  cap (ADR-0011), observed and honored. Numeric per-budget token instrumentation, the dollar ceiling as
  an enforced figure, and per-run spend recording are DEFERRED to the multi-user / unattended milestone.
- **Why:** read-only audit found the three named budgets have no numeric caps and no instrumentation, and
  the per-run dollar ceiling was never recorded — because every run was attended and within the turn cap,
  and the dollar ceiling is scoped to unattended runs. Building metering now instruments a cost-scaling
  mode v1 does not have.
- **Trigger (hard prerequisite-gate):** the deferred instrumentation MUST exist and be green before
  crossing SPEC §2's "no accounts/auth/multi-tenancy" boundary — i.e. before any multi-user, hosted, or
  unattended-at-scale operation. The trigger is the operating-mode change, not a date.
- **Honesty note:** the per-run spend-note discipline lapsed for the 2026-06-21/-22 runs (M2-redesign →
  M5). Under ADR-0015 that discipline is explicitly deferred (not silently dropped) until multi-user
  makes it load-bearing; attended turn-observation is the v1 control of record.
- **Scope vs ADR-0011:** supersedes only the *implication* that v1 closure needs numeric per-budget caps;
  ADR-0011's per-increment cap, model tiers, stop/stall conditions, and dollar-ceiling *policy* stand.
  Cap changes remain HARD-GATE.
- **Status:** ADR-0015 + the SPEC §6 / ROADMAP / CLAUDE.md edits are drafted in NOTES/, awaiting operator
  authorization; apply via lift-lock, operator commit-authorizes. This JOURNAL entry applies only once the
  amendment is authorized.
```

---

## Apply order (once authorized — for reference, NOT done here)

1. `decisions/0015-v1-attended-cost-control.md` — new file (lift `/decisions/**`), operator sets Status: Accepted.
2. SPEC.md §6 (lift `/SPEC.md`) — only if you want the §6 addition (optional; see flag in §2).
3. ROADMAP.md (lift `/ROADMAP.md`) — edits 3a + 3b.
4. CLAUDE.md (lift `/CLAUDE.md`) — the one-line pointer.
5. JOURNAL.md (not locked) — prepend the §5 entry.

Each lock lifted narrowly and restored byte-for-byte (sha256 unchanged); `.claude/settings.json` never staged/committed; `grep -aPc '\x00'` = 0 on every edited file.
