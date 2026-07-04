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
import type { Transcript } from './conversation-module';
import { INTERVIEWER_SYSTEM_PROMPT } from './interviewer-prompt';

/**
 * Fold the interviewer system prompt + the transcript into the single string complete() accepts.
 * `missing` (#39 sufficiency prompt-back): when the completion judgment says the user wants to finish but the
 * interview isn't sufficient to design from, the missing summary is threaded in as a one-turn instruction —
 * ask about the most important gap instead of generating. Absent `missing`, the prompt is byte-identical to
 * before (back-compat locked in tests).
 */
export function buildInterviewerPrompt(transcript: Transcript, missing?: string): string {
  const body = transcript.turns.map((turn) => `${turn.role}: ${turn.content}`).join('\n');
  const promptBack =
    missing === undefined
      ? ''
      : `\n\nThe person has signaled they want to finish, but the interview does not yet cover enough to design from. Still missing: ${missing}. Do not generate; acknowledge they want to wrap up and ask ONE short question about the most important missing item.`;
  return `${INTERVIEWER_SYSTEM_PROMPT}\n\nConversation so far:\n${body}${promptBack}\n\nWrite the assistant's next message:`;
}

export class Interviewer {
  constructor(private readonly llm: LlmClient) {}

  /** The assistant's next message given the conversation so far (empty transcript => the opening turn). */
  async nextTurn(transcript: Transcript, missing?: string): Promise<string> {
    return this.llm.complete(buildInterviewerPrompt(transcript, missing));
  }
}
