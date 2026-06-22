# ADR-0015: v1 cost control is attended operation; numeric per-budget instrumentation deferred to the multi-user milestone
Status: Accepted (2026-06-22)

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
  control (attendance + turn cap) is stated as such in ROADMAP M5 and CLAUDE.md.
- A clear, enforceable gate now stands between v1 and multi-user: no unattended/multi-tenant exposure
  without the deferred instrumentation in place.
- Honesty cost recorded: the per-run spend-note discipline lapsed for the 2026-06-21/-22 runs; under
  this ADR that discipline is explicitly **deferred** (not silently dropped) until the multi-user
  milestone makes it load-bearing. Until then, attended turn-observation is the control of record.
- Changing these caps remains HARD-GATE (human-only), per ADR-0011 §Consequences.
