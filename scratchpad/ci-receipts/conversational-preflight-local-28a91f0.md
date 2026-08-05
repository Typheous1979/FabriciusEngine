# Receipts — feat/conversational-preflight @ 28a91f0 (PR #95, operator manual-review corrections)

**NOT a clean final receipt.** A paid adversary rerun on this head and the four-path manual browser
walkthrough are both owed.

- **Commit:** `28a91f0` on `660bc94`. Changed surfaces: `src/shared/models/exact-part-identity.ts`
  (alias), `src/modules/conversation/conversation-module.ts` (canonical directInput boundary),
  `src/api/handlers.ts` (always-on preflight, `mayOfferReview`, review-bypass guard),
  `src/api/contract.ts`, `src/web/app-state.ts` + `app-shell.tsx` + `conversation-screen.tsx`
  (authoritative control gating), `src/application/electrical-assurance.ts` (review-authority
  policy), tests. **0 locked-surface changes** (`evals/`, CLAUDE.md, SPEC/ARCHITECTURE/ROADMAP/
  PROPERTIES, `decisions/`, `.github/`, `.claude/settings.json` all untouched).

## The four live defects and their corrections
| # | defect | correction | proof |
|---|---|---|---|
| 1 | `Traco TSR 1-2433` unresolved → Ready path blocked | `Traco → Traco Power` in the shared finite alias table | 4/4 variants resolve; Ready path eligible end to end; similar/invented parts still refused |
| 2 | fabricated 3.3 V/5 V rails + phantom rail-coverage blocker | rail clearing unconditional for ANY direct claim (one canonical boundary) | live shape (extraction-emitted `directInput` + rail) → railVolts 0; review shows no rail for all three identity shapes |
| 3 | proven incompatibility deferred to review | preflight ALWAYS-ON, once per request, after every user turn | conflict appears in Conversation on turn 1 with `mayOfferReview=false`; unchanged follow-up releases it without repeating |
| 4 | Review usable while withheld; false "review will name it" | server-authoritative `mayOfferReview` + review-endpoint bypass guard + authored honest sentence | direct review call refused (no review constructed); browser claiming permission refused; carried blocker passes |

## Gates
- `npm run acceptance:keyless` — **24/24 PASS (13.9 s)**, all pre-existing scenarios green.
- `env -u ANTHROPIC_API_KEY npm run ci:canonical` — **PASS (15.2 s)**: 1200 passed | 28 skipped
  (107 files) · eval 9/9 suiteMean 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
- Focused: preflight-live-integration 18 · preflight-routing 19 · continuation round-trip 10 ·
  diagnostics/replay 11 · electrical-assurance 16.
- **Diagnostics** (temp dir, enabled): blocker code + ownership captured, normalized `directInput`
  with `railVolts: 0`, handoff decision recorded, **no raw prose**, replay reproduces without an LLM.

## Owed
1. Complete attended paid adversary rerun on `28a91f0` — live preflight timing, interviewer output,
   exact-part resolution, extraction/normalization and browser handoff all changed.
2. The four-path manual browser walkthrough with `FABRICIUS_DIAGNOSTICS=1`, confirming each path
   produces a sanitized reproducible artifact.
3. #86 API-adversary coverage gap stays open. **Do not merge.**
