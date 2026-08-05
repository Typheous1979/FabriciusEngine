# Acceptance + canonical receipts — feat/conversation-efficiency @ 84cdc14 (PR #93)

- **Commit:** `84cdc14` "feat(conversation): structured decision continuity, duplicate-question
  prevention, placeholder-leak removal (related #71 #72)" — 36 files, +1621/−37, off main
  `9034c20`. Product surfaces changed: ContinuationState/contract, completion-judgment schema +
  prompt, interviewer prompt + reply guard, extraction prompt + scrub, handleTurn/handleExtract
  gating, session-seam signatures. `evals/`, CLAUDE.md, workflows, policy untouched.
- **acceptance:keyless:** `env -u ANTHROPIC_API_KEY npm run acceptance:keyless` — **14/14 PASS
  (9.2 s)**: the original 8 scenarios byte-unaltered + i (suggestion → bare acceptance → no
  re-ask + exact authored handoff), j (correction supersedes LCD→OLED), k (regulator refusal
  binding), l (contradiction → one clarification → resolution → ready), m (literal <UNKNOWN>
  never visible on conversation/review/result), n (concise handoff equals the authored constant).
- **ci:canonical:** `env -u ANTHROPIC_API_KEY npm run ci:canonical` (keyless gate of record,
  devcontainer, 2026-08-03) — **FINAL PASS (14.6 s)**: 1026 passed | 28 skipped (97 files) · eval
  9/9 suiteMean 1.000 · smoke 7/7 · properties 4/4 seed 20260705. Efficiency ceilings recorded:
  simple-clock 3 questions / battery-clock 4 / alarm-tone-clock 4; repeated-question count 0;
  conversation-critical unresolved 0.
- **OWED (operator-attended):** the COMPLETE paid adversary suite on product head `84cdc14`
  (prompts + extraction + turn gating changed — separate terminal, provider key outside this
  process, judge advisory), then ONE targeted manual conversation. **Do not merge.**
