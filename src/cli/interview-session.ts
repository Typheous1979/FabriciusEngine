// The interview session loop + the generation seam (#47) — factored OUT of interview.ts so the
// recoverable-failure behavior is deterministically testable (interview.ts is top-level main() +
// readline, outside the vitest glob; this module has no AnthropicLlmClient and no readline, so tests
// drive it with stubs — CI stays hermetic).
//
// The #47 contract this module owns: a failed generation NEVER ends the session. The transcript is
// preserved, the user gets a plain-language message (recoveryMessage — no stack trace), and the loop
// continues: rephrase, add information, /done to retry generation, or /quit to leave deliberately.
// Fail-honest (the extraction rejection was CORRECT) must be fail-recoverable (the session survives it).

import type { ConversationModule, Transcript } from '../modules/conversation/conversation-module';
import { ExtractionValidationError } from '../modules/conversation/conversation-module';
import { resolveCompletionAction } from '../modules/conversation/completion-judgment';
import type { CompletionJudgment } from '../shared/models';
import type { Recommender } from '../modules/recommend/recommender';
import type { ComponentSearchProvider } from '../modules/search/component-search-provider';
import { renderArtifactText } from '../presentation/render-text';

export type GenerateOutcome = { ok: true } | { ok: false; message: string };

export interface GenerateDeps {
  conversation: ConversationModule;
  recommender: Recommender;
  provider: ComponentSearchProvider;
}

/**
 * The plain-language recovery wording (no stack trace, no error-class jargon; states that part of the
 * design couldn't be represented, that the conversation is intact, and the three paths forward).
 */
export function recoveryMessage(err: unknown): string {
  if (err instanceof ExtractionValidationError && err.invalidTags.length > 0) {
    const named = err.invalidTags.map((t) => `"${t}"`).join(', ');
    return [
      "I couldn't turn part of your design into the fixed list of part types this app knows.",
      `(What didn't fit came out as: ${named}.)`,
      'Nothing is lost — our whole conversation is still here. You can:',
      '  - keep talking: describe that part differently, or add more details,',
      '  - type /done to try generating again, or',
      '  - type /quit to leave.',
    ].join('\n');
  }
  return [
    'Something went wrong while generating your design.',
    'Nothing is lost — our whole conversation is still here.',
    'You can keep talking, type /done to try again, or type /quit to leave.',
  ].join('\n');
}

/**
 * The generation step (extract → recommend → render), recoverable: any failure becomes {ok:false} with
 * the user-facing message — the caller decides to continue the session, never to die. The requirements
 * diagnostic prints as soon as extracted (extraction faults stay distinct from pipeline faults, and any
 * confabulated io is visible and attributable).
 */
export async function generateDesign(
  deps: GenerateDeps,
  transcript: Transcript,
  print: (line: string) => void,
): Promise<GenerateOutcome> {
  try {
    print('\n── Extracted Requirements ──');
    const requirements = await deps.conversation.extract(transcript);
    print(JSON.stringify(requirements, null, 2));

    print('\n── Suggested design ──');
    const result = await deps.recommender.recommend(requirements, deps.provider);
    print(renderArtifactText(result));
    return { ok: true };
  } catch (err) {
    return { ok: false, message: recoveryMessage(err) };
  }
}

export interface InterviewSessionDeps {
  /** The interviewer's next message (empty transcript => the opening turn); `missing` = the prompt-back. */
  nextTurn: (transcript: Transcript, missing?: string) => Promise<string>;
  /** The per-turn completion + sufficiency judgment (#39). */
  judge: (transcript: Transcript) => Promise<CompletionJudgment>;
  /** The recoverable generation step (generateDesign, or a stub in tests). */
  generate: (transcript: Transcript, print: (line: string) => void) => Promise<GenerateOutcome>;
}

export interface InterviewIo {
  /** One line of user input. */
  ask: () => Promise<string>;
  /** One line of output to the user. */
  say: (line: string) => void;
}

/**
 * The full interview session: interview loop → generation, repeated until generation succeeds or the
 * user quits. Returns the transcript (tests assert survival on it; the CLI ignores it). #39 semantics
 * unchanged: one prompt-back per interview; /done and /quit are deterministic overrides that never reach
 * the judgment.
 */
export async function runInterviewSession(deps: InterviewSessionDeps, io: InterviewIo): Promise<Transcript> {
  const transcript: Transcript = { turns: [] };

  // Opening assistant turn (empty transcript => the prompt produces the greeting + first question).
  const opening = await deps.nextTurn(transcript);
  transcript.turns.push({ role: 'assistant', content: opening });
  io.say(`assistant: ${opening}\n`);

  // #39: one prompt-back per interview — when the user signals done but the conversation isn't
  // sufficient, the interviewer asks about the biggest gap ONCE; a repeated done signal is respected.
  let promptedBack = false;
  // #47: set after a failed generation — the FIRST turn after a failure skips the completion judgment
  // and goes straight to the interviewer. Without this, a conversation already judged "done" would be
  // re-judged done on the very next turn and bounce the user straight back into the failing generation:
  // the added turn would never genuinely reach the interviewer. Judging resumes on the following turn.
  let recovering = false;

  for (;;) {
    // ── interview phase ──
    for (;;) {
      const line = (await io.ask()).trim();
      if (line === '/quit') {
        return transcript; // deliberate exit — the only way out besides a successful generation
      }
      if (line === '') {
        continue; // re-prompt on an empty line
      }
      if (line === '/done') {
        break; // explicit completion override (not added to the transcript; never reaches the judgment)
      }
      transcript.turns.push({ role: 'user', content: line });
      if (recovering) {
        recovering = false;
        const reply = await deps.nextTurn(transcript);
        transcript.turns.push({ role: 'assistant', content: reply });
        io.say(`\nassistant: ${reply}\n`);
        continue;
      }
      const judgment = await deps.judge(transcript);
      const action = resolveCompletionAction(judgment, promptedBack);
      if (action === 'terminate') {
        break;
      }
      if (action === 'prompt-back') {
        promptedBack = true;
      }
      const reply = await deps.nextTurn(transcript, action === 'prompt-back' ? judgment.missing : undefined);
      transcript.turns.push({ role: 'assistant', content: reply });
      io.say(`\nassistant: ${reply}\n`);
    }

    // ── generation phase (recoverable, #47) ──
    const outcome = await deps.generate(transcript, io.say);
    if (outcome.ok) {
      return transcript;
    }
    io.say(`\n${outcome.message}\n`);
    recovering = true;
  }
}
