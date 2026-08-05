# CI receipt — feat/power-source-hardware, operator live-review corrections (temporary hosted-CI exception, #89)

- **UTC timestamp:** 2026-08-03T05:20Z
- **Branch:** feat/power-source-hardware
- **Audited commit:** c4af1e5 (exact catalog identity + binding negative constraints; docs included)
- **Command:** `npm run ci:canonical` (environment carries no provider key — hermetic by state; env-gated live surfaces self-skip)

| # | Stage | Result |
|---|---|---|
| 1 | npm ci | PASS |
| 2 | lint | PASS |
| 3 | typecheck | PASS |
| 4 | unit tests | PASS — **890 passed \| 25 skipped (91 files)** (was 848\|23/89: +42 deterministic, +2 env-gated live skips) |
| 5 | web build | PASS |
| 6 | eval (full) | PASS — **9/9, suiteMean 1.000** |
| 7 | eval (smoke) | PASS — **7/7, suiteMean 1.000** |
| 8 | properties | PASS — **4/4**, seed 20260705 |

**FINAL: PASS (13.1s).** evals/ byte-identical; PROPERTIES.md, decisions/, SPEC/ARCHITECTURE/ROADMAP/CLAUDE untouched.

**Paid adversary revalidation of this head: BLOCKED — `ANTHROPIC_API_KEY` absent from the session
environment** (verified: fresh shells read absent; `npm run adversary` fails with the clean no-key
error, key never logged). Required before merge (extraction + safety behavior changed); the two new
env-gated live extraction proofs (E-A/E-B) run under the same key. Awaiting the operator.
