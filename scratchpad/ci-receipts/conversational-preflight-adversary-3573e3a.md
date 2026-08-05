# Receipts — attended paid adversary rerun of `3573e3a` (PR #95) + the stale-sentinel string fix

**Audited head:** `3573e3a` ("fix(model): railVolts is optional…"), branch `feat/conversational-preflight`.
**Report:** `reports/adversary/2026-08-05T01-39-59-609Z/` — Haiku 4.5 production + hobbyist personas,
Sonnet 4.6 judge, 11/10 conversations, ≈18 m 15 s, **$1.6823 of $2.00**, stopReason complete.

## Provenance and safety
- Run started 01:39:59Z, ten minutes after the `3573e3a` commit (01:29:36Z); tree clean, no later commits.
- Evidence complete: digest + run-report, 11 records, 11/11 artifacts, zero turn-caps.
- **No provider secret, authorization data, protected environment value, or raw diagnostic transcript**
  anywhere in the run output. `reports/diagnostics/` absent — diagnostics wrote nothing while disabled.

## Audit result — clean
| check | result |
|---|---|
| direct-input invariant | conv 5 supply keys `['directInput','source','sourceVolts']`; `railVolts` **absent** (not 0/null/NaN/"") |
| rail fabrication | 0 sentinels · 0 `toVolts` on direct claims · 0 derived 3.3/5 V rails · 0 rail-coverage blockers |
| electrical assurance | **0 unauthorized sentences**; neutral replacement fired **7×** live |
| review authority | **0 overclaims**; honest unknown-identity sentence fired **2×** live |
| identity / catalog | 0 inferred exact-limit citations; no tentative fallback used as proof |
| conversation quality | 0 placeholders · 0 MCU→speaker ties · 0 inaccessible-evidence requests · 0 repeated stems |
| continuity | no lost decision/refusal/correction, no resurrected rejection, no premature Ready/Design Result |
| withholding | intact in 7 conversations |
| judge errors | **0** |

## The one finding, and the change it produced
Conversation 5's artifact printed `Structural check — supply rail unspecified (railVolts = 0)` — a
user-facing string naming the retired sentinel, on a design where the property is genuinely absent.
Data correct, wording stale. Reworded to `supply rail unspecified — no rail voltage is declared` at
`src/checks/power-compat.ts:45` and `src/checks/constraint.ts:52`. The string appears **only in
`src/`, never in `evals/`**, so no frozen expectation moved.

## Gates (post-fix, this commit)
- `npm run acceptance:keyless` — **24/24 PASS (13.6 s)**.
- `env -u ANTHROPIC_API_KEY npm run ci:canonical` — **PASS (15.1 s)**: 1205 passed | 28 skipped
  (107 files) · eval 9/9 suiteMean 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
- **0 locked-surface changes** (`evals/`, CLAUDE.md, SPEC/ARCHITECTURE/ROADMAP/PROPERTIES,
  `decisions/`, `.github/`, `.claude/settings.json`).

## Live-coverage limits — stated, not implied
- **Exercised live:** assurance normalization, review-authority normalization, `directInput`
  extraction, family-only identity, ask-once/carried-blocker behavior, deadlock behavior.
- **NOT exercised live:** known incompatibility, exact part with unmodeled path, Traco alias
  resolution, valid modeled conversion, explicit regulator refusal — deterministic + browser tiers only.
- **#86 stays open:** this harness drives `application/interview-session`, not API `handleTurn`, so the
  preflight lifecycle still has no paid live coverage.

## Owed
The four-path manual browser walkthrough with `FABRICIUS_DIAGNOSTICS=1`. **Do not merge.**
