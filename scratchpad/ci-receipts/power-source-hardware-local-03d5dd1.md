# CI receipt — feat/power-source-hardware, post-adversary bookkeeping head (temporary hosted-CI exception, #89)

- **UTC timestamp:** 2026-08-03T04:36:06Z (recorded run 04:37Z)
- **Branch:** feat/power-source-hardware
- **Audited commit:** 03d5dd1 (03d5dd121d1a74368d8d49df8d680b3adcdeaa5e) — docs-only delta over b3f14d5 (PROGRESS.md + JOURNAL.md adversary bookkeeping)
- **Command:** `env -u ANTHROPIC_API_KEY npm run ci:canonical` (keyless — the hermetic gate of record; live surfaces self-skip)

| # | Stage | Result |
|---|---|---|
| 1 | npm ci | PASS (4.5s) |
| 2 | lint | PASS (1.2s) |
| 3 | typecheck | PASS (1.3s) |
| 4 | unit tests | PASS — **848 passed \| 23 skipped (89 files)** |
| 5 | web build | PASS (0.7s) |
| 6 | eval (full) | PASS — **9/9, suiteMean 1.000** |
| 7 | eval (smoke) | PASS — **7/7, suiteMean 1.000** |
| 8 | properties | PASS — **4/4**, seed 20260705 |

**FINAL: PASS (13.1s).** Totals identical to the b3f14d5 receipt (docs-only change).

Note: a first rerun executed WITH `ANTHROPIC_API_KEY` in the shell ran the 23 env-gated live tests
(871 ran, 0 skipped); one live-model extraction test (E6, `audio-amplifier` tag) failed once and
passed on immediate re-run — model variance on a surface this branch does not touch (branch diff
contains no extraction/prompt/conversation files). The keyless gate above is the gate of record.

Attended paid/adversary validation of b3f14d5: RAN 2026-08-03, clean — receipt on PR #90.
