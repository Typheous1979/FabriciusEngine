# Receipts — feat/conversational-preflight @ 2f6f9e9 (PR #95, #94 slice 1)

- **Commit:** `2f6f9e9` off main `d7f8a5f`; PR **#95** OPEN, related to #94, closes nothing.
  50 files (+~2.6k). No `evals/`, CLAUDE.md, SPEC/ARCHITECTURE/ROADMAP/PROPERTIES, `decisions/`,
  `.github/`, or `.claude/settings.json` — **0 locked-surface changes**. Diff secret-scanned clean;
  `reports/diagnostics/` confirmed gitignored.

## Failing-scenario classification (before any edit)
| scenario | first-turn preflight status | ownership | action taken |
|---|---|---|---|
| d | design-incompatible | design-incompatible | +1 follow-up turn (rule B) |
| f | design-incompatible | design-incompatible | +1 follow-up turn (rule B) |
| g | design-incompatible | conversation+catalog+design | +1 follow-up turn (rule B) |
| k | design-incompatible | design-incompatible | +1 follow-up turn (rule B) |
| o | design-incompatible | design-incompatible | +1 follow-up turn (rule B) |
| s | design-incompatible | design-incompatible | +1 follow-up turn (rule B) |
| p | conversation-action-required | conversation-resolvable | +1 follow-up ("keep it unresolved") (rule A) |
| q | conversation-action-required | conversation+catalog | +1 follow-up (rule A) |
| t | conversation-action-required | conversation-resolvable | +1 follow-up ("I don't know") (rule A) |
| w | review-with-catalog-blockers | catalog-resolvable | **none** — already offers review (rule C) |
| c, e, i2, j, l2, m, n, x | ready | — | **none** — no `ready` regression (rule D) |

Follow-ups contain only the person's answer; no original project message is resent (that had caused
duplicate transcript keys and console-guard failures), and no scripted judge reconstructs state.

## Behavior
- **design-incompatible:** withhold review + explain once + ask which user constraint changes →
  next turn, same fingerprint → review permitted, status still design-incompatible, generation
  disabled, never described as ready/passed/resolved/safe.
- **conversation-resolvable:** identical lifecycle; an unanswered/declined/"I don't know" blocker is
  carried, never re-asked.
- **catalog-resolvable:** review offered immediately, no interrogation.
- **Server authority:** run counter normalized (negative/NaN/Infinity buy nothing) +
  `PREFLIGHT_TRANSCRIPT_CEILING` from the validated transcript; tampered continuation claiming
  ready/eligible/resolved is ignored and recomputed.
- **Continuation:** `decisions` + `preflight` round-trip through one `CARRIED_CONTINUATION_FIELDS`
  list with a drift lock; legacy states without them stay valid and fail-closed.

## Gates
- `npm run acceptance:keyless` — **24/24 PASS (13.5 s)**
- `env -u ANTHROPIC_API_KEY npm run ci:canonical` — **PASS (14.7 s)**: 1166 passed | 28 skipped
  (105 files) · eval 9/9 suiteMean 1.000 · smoke 7/7 · properties 4/4 seed 20260705
- Focused suites: preflight routing (19), diagnostics/replay/sanitizer (11), continuation
  round-trip/tamper/bounds (10).

## Owed
Complete **attended paid adversary run** on product head `2f6f9e9` (interviewer handoff and
multi-turn behavior changed), from a separate terminal with the key outside this process.
**Do not merge.**
