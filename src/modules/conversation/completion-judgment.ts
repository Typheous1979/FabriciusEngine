// Completion-judgment plumbing (#39) — the prompt that asks the model to JUDGE the interview state (done +
// sufficient + what's missing), and the pure action rule the CLI loop applies to the result. The judgment
// call itself lives on ConversationStateMachine.judgeCompletion (constructor-injected LlmClient, mirroring
// LlmConversationModule); the result type/schema live in shared/models/completion-judgment (layering:
// shared/llm registers the schema). Kept in its own small file so the judgment prompt can be iterated like
// interviewer-prompt.ts without touching the state machine.

import type { Transcript } from './conversation-module';
import type { CompletionJudgment } from '../../shared/models';

/**
 * The per-turn judgment prompt: a short rubric + the role-labeled transcript (the buildExtractionPrompt body
 * format). Deliberately SMALL — this is a classification, not a second interviewer.
 */
export function buildCompletionJudgmentPrompt(transcript: Transcript): string {
  const body = transcript.turns.map((t) => `${t.role}: ${t.content}`).join('\n');
  return `Judge the state of this hobbyist electronics design interview. You are NOT the interviewer — return only the judgment.

- done: has the user signaled they are finished describing the project and want the parts list generated? An affirmation that merely answers the assistant's most recent question ("that works", "sounds good", "three sounds good") is NOT a finish signal — judge the final user message in the context of what it replies to.
- sufficient: does the conversation pin down enough to design from — a microcontroller (chosen, or explicitly left to us to pick), each sensor/peripheral WITH how it connects, and how the project is powered? Judge the person's INTENT, not catalog proof: a fact they were asked for and could not supply (an exact board model they do not own yet, for example) is an honestly recorded unknown, not an insufficiency — the deterministic review names it and decides what can be generated. Never withhold sufficiency waiting for evidence the person cannot provide.
- missing: when not sufficient, a brief plain-language list of what is still missing.
- decisions: the NEW or CHANGED decision state from the final exchange only (omit unchanged state), as an array of {topic, kind, detail}. kind is exactly one of: "decision" — a choice the user stated or just accepted; "proposal" — a suggestion the assistant just made that the user has not yet accepted (a proposal is not a fact); "rejection" — a suggestion the user declined; "constraint" — an explicit refusal or restriction the user stated ("do not use a regulator", "no audio", "no SD card"); "contradiction" — the user's own statements now conflict and need one targeted clarification. topic is a short lowercase subject ("display", "power source", "audio"); detail is plain words keeping the user's wording. A correction ("use OLED instead of the LCD", "actually USB power") is a new "decision" on the same topic — it supersedes the old one. A statement naming the CURRENT accepted choice again — even phrased against an alternative ("use the LCD instead of the OLED" when LCD is already the accepted decision) — is a REAFFIRMATION, not a contradiction: report a "decision" repeating the accepted value plus a "rejection" of the alternative. Report "contradiction" ONLY when two ACTIVE stated requirements are genuinely incompatible — never when the statement is compatible with the current accepted decision. Report explicit refusals as "constraint" even when also captured elsewhere. Use "asked" when the assistant just put a question to the person and the answer has not arrived yet, and "unresolved" when the person answered but could not resolve it ("I don't know", "I haven't bought it yet", "you pick") — an unresolved item is recorded honestly, must never be asked again, and does NOT prevent the interview from being done. Never invent decisions the exchange did not contain.

Conversation:
${body}`;
}

export type CompletionAction = 'continue' | 'prompt-back' | 'terminate';

/**
 * The SERVER-AUTHORITATIVE completion handoff for the web (operator-review blocker 1): when the
 * shared judgment terminates, the web's turn endpoint answers with THIS authored message — no
 * interviewer call, no typed-command instruction — and flags the state readyForReview. The wording is
 * deliberately neutral about mechanism: the interface offers "Review requirements" as an action; the
 * assistant never teaches CLI commands to a browser.
 */
export const READY_FOR_REVIEW_MESSAGE =
  'I have enough information to prepare the requirements review. Choose "Review requirements" whenever you are ready — you can also keep adding details first.';

/**
 * The pure rule the CLI loop applies to a judgment — ONE prompt-back per interview: `missing` summarizes ALL
 * gaps at once, so a single prompt-back covers them collectively, and a REPEATED done signal after it is
 * respected unconditionally (no nag loop). Deterministic overrides (/done, exact "generate it") never reach
 * this rule — they terminate upstream.
 */
export function resolveCompletionAction(j: CompletionJudgment, promptedBack: boolean): CompletionAction {
  if (!j.done) return 'continue';
  if (j.sufficient) return 'terminate';
  return promptedBack ? 'terminate' : 'prompt-back';
}
