# CI receipt — PR #88, local canonical gate (temporary hosted-CI exception)

- **UTC timestamp:** 2026-08-03T01:00:32Z
- **Branch:** ci/keyless-canonical-gate
- **Audited commit:** f0bcfe2 (f0bcfe211d7940c274a0f3e0af8941723d3ef9bd)
- **Command:** `npm run ci:canonical` (scripts/ci-canonical.mjs — the shared gate of record sequence)

## Stage results (run of record on this head's tree)
| # | Stage | Result |
|---|---|---|
| 1 | npm ci | PASS (4.3s) |
| 2 | lint | PASS (1.2s) |
| 3 | typecheck | PASS (1.3s) |
| 4 | unit tests | PASS (4.0s) — **826 passed \| 23 skipped (88 files)** |
| 5 | web build | PASS (0.8s) |
| 6 | eval (full) | PASS — **9/9, suiteMean 1.000, gate=pass** |
| 7 | eval (smoke) | PASS — **7/7, suiteMean 1.000, gate=pass** |
| 8 | properties | PASS — **4/4**, committed seed 20260705 |

## Verdict
**PASS** — FINAL: PASS (12.8s total).

## Hosted-CI status
GitHub Actions could not execute this gate: GitHub returned
`Actions has been disabled for this user` (HTTP 422 on workflow_dispatch; PR/push events produce no
runs; the repository's historical workflow-run count is zero). Tracked by the restore-Actions
blocker issue; this receipt + explicit operator approval substitute for the hosted check under the
documented temporary exception. No claim of hosted CI passing is made.
