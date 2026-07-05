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

export type GenerateOutcome = { ok: true } | { ok: false; invalidTags: string[] };

export interface GenerateDeps {
  conversation: ConversationModule;
  recommender: Recommender;
  provider: ComponentSearchProvider;
}

/**
 * The plain-language recovery wording (#47/#49 — no stack trace, no error-class jargon; NAMES the values
 * when known, states the conversation is intact, and gives the paths forward). `repeat` (#49 gap 3): a
 * second failure never repeats the identical message — it recommends /done, the guaranteed-progress path.
 * Values-unknown (non-enum failure): the generic wording for first AND repeat — the documented boundary
 * (a non-enum failure has no notes fallback, so a /done recommendation there would be false hope).
 */
export function recoveryMessage(invalidTags: string[], repeat: boolean): string {
  if (invalidTags.length > 0) {
    const named = invalidTags.map((t) => `"${t}"`).join(', ');
    if (repeat) {
      return [
        `I still couldn't represent these as known part types: ${named}.`,
        "Rephrasing is unlikely to help — this is a gap in my catalog, not your description. I recommend typing /done: I'll generate what I can represent, and the rest stays in the design notes.",
        '(You can also keep talking, or type /quit to leave.)',
      ].join('\n');
    }
    return [
      `I couldn't represent these as known part types: ${named}.`,
      "That's a gap in my catalog, not a problem with your design. I'll keep them in the design notes — you don't need to rephrase them.",
      'Nothing is lost — our whole conversation is still here. You can:',
      '  - keep talking or add details,',
      "  - type /done to generate the design (parts I can't represent stay in the notes), or",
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
 * The generation step (extract → recommend → render), recoverable: any failure becomes {ok:false}
 * carrying the violating values (the SESSION composes the user-facing message — the repeat state lives
 * there). `priorInvalidTags` (#49) threads earlier failures' values into the pre-seeded extraction. The
 * requirements diagnostic prints as soon as extracted (extraction faults stay distinct from pipeline
 * faults, and any confabulated io is visible and attributable).
 */
export async function generateDesign(
  deps: GenerateDeps,
  transcript: Transcript,
  print: (line: string) => void,
  priorInvalidTags: string[] = [],
): Promise<GenerateOutcome> {
  try {
    print('\n── Extracted Requirements ──');
    const requirements = await deps.conversation.extract(transcript, priorInvalidTags);
    print(JSON.stringify(requirements, null, 2));

    print('\n── Suggested design ──');
    const result = await deps.recommender.recommend(requirements, deps.provider);
    print(renderArtifactText(result));
    return { ok: true };
  } catch (err) {
    return { ok: false, invalidTags: err instanceof ExtractionValidationError ? err.invalidTags : [] };
  }
}

export interface InterviewSessionDeps {
  /** The interviewer's next message (empty transcript => the opening turn); `missing` = the #39
   * prompt-back; `extractionFailed` = the #49 system note (the values a failed extraction rejected). */
  nextTurn: (transcript: Transcript, missing?: string, extractionFailed?: string[]) => Promise<string>;
  /** The per-turn completion + sufficiency judgment (#39). */
  judge: (transcript: Transcript) => Promise<CompletionJudgment>;
  /** The recoverable generation step (generateDesign, or a stub in tests); `priorInvalidTags` = the
   * accumulated known-bad values that pre-seed the extraction (#49). */
  generate: (
    transcript: Transcript,
    print: (line: string) => void,
    priorInvalidTags: string[],
  ) => Promise<GenerateOutcome>;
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
  // #49: transparency state. `accumulatedInvalidTags` = every value any failed generation rejected —
  // composes the user message, grounds the interviewer's one-turn system note, and PRE-SEEDS the next
  // extraction (the message's notes promise is thereby mechanically honest). `failureCount` drives the
  // escalation: a repeat failure never shows the identical message — it recommends /done. Consciously
  // accepted: there is no force-generate floor; a pathological repeat-failure leaves a live, honest
  // session with /quit — the schema stays the contract, and a faked Requirements is never produced.
  let failureCount = 0;
  let accumulatedInvalidTags: string[] = [];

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
        // #49 gap 2: this ONE turn carries the failure to the interviewer as a system note (grounded, so
        // it can answer "what parts are not fitting?" from the report instead of guessing). The reply
        // enters the transcript, so the note needs no persistence — later turns are note-free (no leak).
        const reply = await deps.nextTurn(transcript, undefined, accumulatedInvalidTags);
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

    // ── generation phase (recoverable, #47/#49) ──
    const outcome = await deps.generate(transcript, io.say, accumulatedInvalidTags);
    if (outcome.ok) {
      return transcript;
    }
    failureCount += 1;
    accumulatedInvalidTags = [...new Set([...accumulatedInvalidTags, ...outcome.invalidTags])];
    io.say(`\n${recoveryMessage(accumulatedInvalidTags, failureCount >= 2)}\n`);
    recovering = true;
  }
}
