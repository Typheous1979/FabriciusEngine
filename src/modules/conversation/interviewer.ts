// Interviewer — generates the ASSISTANT side of the design dialogue (Inc 3). This is the piece that did
// not exist: ChatApp fakes the assistant line, and the conversation module only EXTRACTS. The interviewer
// drives the conversation forward, asking clarifying questions until enough is pinned to extract.
//
// It reuses the LlmClient.complete medium. Since complete() takes a single string, the system prompt is
// FOLDED into the prompt together with the transcript — mirroring buildExtractionPrompt in
// conversation-module.ts. (If instruction-following is weak, the first fix is a real `system` field on
// LlmClient.complete — see interviewer-prompt.ts.) No conversation-state or completion logic lives here;
// that stays in ConversationStateMachine. This is a pure wrapper, testable with MockLlmClient (no network).

import type { LlmClient } from '../../shared/llm/llm-client';
import type { DecisionRecord } from '../../shared/models/conversation-decisions';
import type { Transcript } from './conversation-module';
import { renderDecisionLedger } from './decision-ledger';
import { INTERVIEWER_SYSTEM_PROMPT, INTERVIEWER_SYSTEM_PROMPT_WEB } from './interviewer-prompt';

/** Which completion-handoff wording the interviewer teaches: typed commands (CLI) or the Review
 *  requirements action (web). Everything else in the guidance is IDENTICAL by construction. */
export type InterviewerVariant = 'cli' | 'web';

/**
 * Recognizable INTERNAL prompt scaffolding in a model reply (the live leak was
 * "user: same power supply Write the assistant's next message:"). Fail-closed consumer contract: a
 * reply matching this is REJECTED as malformed model output — never sanitized, never committed to a
 * transcript, never rendered. Patterns are deliberately narrow: a bare role-label at a line start, or
 * the folded prompt's closing instruction.
 */
const SCAFFOLDING_PATTERNS: RegExp[] = [
  /write the assistant's next message/i,
  /^\s*(user|assistant)\s*:/im,
];

export function containsPromptScaffolding(text: string): boolean {
  return SCAFFOLDING_PATTERNS.some((re) => re.test(text));
}

/**
 * A BRACKETED literal placeholder in a model reply — `<UNKNOWN>`, `[TBD]`, `<n/a>` — is corrupted
 * model output, exactly like prompt scaffolding: rejected fail-closed, never committed, never
 * rendered (feat/conversation-efficiency, placeholder-leakage removal). Deliberately narrow: only
 * bracketed forms, so ordinary English ("the unknown quantity here is current draw") never trips it.
 */
const PLACEHOLDER_LEAK_RE = /[<[]\s*(unknown|n\/?a|tbd|todo)\s*[>\]]/i;

export function containsPlaceholderLeak(text: string): boolean {
  return PLACEHOLDER_LEAK_RE.test(text);
}

/**
 * INACCESSIBLE-EVIDENCE requests — the adversary turn-cap class made deterministic. Fabricius
 * cannot browse a URL or inspect an image, so asking the person to send a product link, store
 * page, datasheet URL, photo, screenshot, or packaging label is a request it can never consume:
 * live, it produced an eight-turn deadlock that never reached Requirements Review. Such a reply is
 * corrupted output in exactly the sense the scaffolding and placeholder guards already mean —
 * rejected fail-closed, never committed, never rendered.
 *
 * Narrow by construction: a REQUEST/PROMISE verb aimed at the person must meet an inaccessible
 * OBJECT. Ordinary usage stays clear ("the datasheet says 3.6 V", "check the label when it
 * arrives" — no request to send anything to Fabricius).
 */
const EVIDENCE_REQUEST_RE =
  /\b(send|share|paste|upload|post|give|show|provide|attach|snap|take|grab|come back|get me|tell me)\b[^.?!]{0,70}\b(link|url|product page|store page|listing|photo|picture|screenshot|image|packaging|the box)\b|\b(link|url|product page|store page|photo|picture|screenshot|image)\b[^.?!]{0,40}\b(so (i|we) can (verify|check|look|confirm)|and i'?(ll| will) (verify|check|confirm|look))\b/i;

export function containsInaccessibleEvidenceRequest(text: string): boolean {
  return EVIDENCE_REQUEST_RE.test(text);
}

/**
 * Fold the interviewer system prompt + the transcript into the single string complete() accepts.
 * `missing` (#39 sufficiency prompt-back): when the completion judgment says the user wants to finish but the
 * interview isn't sufficient to design from, the missing summary is threaded in as a one-turn instruction —
 * ask about the most important gap instead of generating. Absent `missing`, the prompt is byte-identical to
 * before (back-compat locked in tests).
 */
/** The #39 prompt-back and #49 failure-note instruction text, shared VERBATIM by the folded prompt
 *  and the structured-chat system text so the two paths cannot drift. */
function turnInstructions(
  missing?: string,
  extractionFailed?: string[],
  decisions?: readonly DecisionRecord[],
): string {
  // The decision ledger (feat/conversation-efficiency): the deterministic record of what is already
  // settled, pending, rejected, or contradictory — rendered once here so both prompt paths carry
  // the identical block. Absent/empty decisions add NOTHING (legacy prompts stay byte-identical).
  const ledgerBlock =
    decisions === undefined || decisions.length === 0 ? '' : `\n\n${renderDecisionLedger(decisions)}`;
  const promptBack =
    missing === undefined
      ? ''
      : `\n\nThe person has signaled they want to finish, but the interview does not yet cover enough to design from. Still missing: ${missing}. Do not generate; acknowledge they want to wrap up and ask ONE short question about the most important missing item.`;
  // #49 gap 2 — the interviewer must never GUESS about system state it cannot observe: after a failed
  // generation the session threads the failure in for ONE turn (the grounded reply then lives in the
  // transcript, so no persistence). The HONESTY CONSTRAINT is in the note itself: state only what the
  // system reported, never speculate about other causes, never promise the parts will appear in the list.
  const failureNote =
    extractionFailed === undefined
      ? ''
      : `\n\nSystem note (not part of the conversation): the app just tried to convert this conversation into its structured parts list and the conversion FAILED validation. ${
          extractionFailed.length > 0
            ? `Requested parts that could not be represented as any known part type: ${extractionFailed
                .map((t) => `"${t}"`)
                .join(', ')}. The app keeps unrepresentable parts in the design notes; they will not appear as catalog parts in the generated list. In your next message, address this honestly and state only what this note reports: tell the person which parts cannot be filed under a known part type and that they stay in the design notes, then continue the interview.`
            : 'The app could not determine which specific parts caused the failure. In your next message, address this honestly and state only what this note reports: tell the person the conversion failed and that the app could not pinpoint which parts caused it, then continue the interview.'
        } Never speculate about other causes, and never promise these parts will appear in the parts list.`;
  return `${ledgerBlock}${promptBack}${failureNote}`;
}

export function buildInterviewerPrompt(
  transcript: Transcript,
  missing?: string,
  extractionFailed?: string[],
  variant: InterviewerVariant = 'cli',
  decisions?: readonly DecisionRecord[],
): string {
  const body = transcript.turns.map((turn) => `${turn.role}: ${turn.content}`).join('\n');
  const base = variant === 'web' ? INTERVIEWER_SYSTEM_PROMPT_WEB : INTERVIEWER_SYSTEM_PROMPT;
  return `${base}\n\nConversation so far:\n${body}${turnInstructions(missing, extractionFailed, decisions)}\n\nWrite the assistant's next message:`;
}

/**
 * The SYSTEM text for the structured-chat path (the scaffolding fix): the full interviewer guidance
 * plus the per-turn #39/#49 instructions — and NOTHING transcript-shaped. The transcript itself rides
 * as structured messages, and there is no closing "Write the assistant's next message:" scaffold: the
 * message structure elicits the next assistant turn by itself.
 */
export function buildInterviewerSystem(
  variant: InterviewerVariant,
  missing?: string,
  extractionFailed?: string[],
  decisions?: readonly DecisionRecord[],
): string {
  const base = variant === 'web' ? INTERVIEWER_SYSTEM_PROMPT_WEB : INTERVIEWER_SYSTEM_PROMPT;
  return `${base}${turnInstructions(missing, extractionFailed, decisions)}`;
}

export class Interviewer {
  constructor(
    private readonly llm: LlmClient,
    private readonly variant: InterviewerVariant = 'cli',
  ) {}

  /**
   * The assistant's next message given the conversation so far (empty transcript => the opening turn).
   * Prefers the STRUCTURED chat path (system field + role-typed messages — no foldable scaffold);
   * falls back to the legacy folded complete() for clients without the capability.
   */
  async nextTurn(
    transcript: Transcript,
    missing?: string,
    extractionFailed?: string[],
    decisions?: readonly DecisionRecord[],
  ): Promise<string> {
    if (this.llm.chat !== undefined) {
      return this.llm.chat(
        buildInterviewerSystem(this.variant, missing, extractionFailed, decisions),
        transcript.turns.map((t) => ({ role: t.role, content: t.content })),
      );
    }
    return this.llm.complete(
      buildInterviewerPrompt(transcript, missing, extractionFailed, this.variant, decisions),
    );
  }
}
