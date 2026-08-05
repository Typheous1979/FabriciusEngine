// The interview session loop + the generation seam (#47) — the NEUTRAL APPLICATION SEAM. It lived in
// src/cli/ while the CLI was its only caller; the Phase 1 local runtime bridge moved it here UNCHANGED
// (pure relocation — same relative depth, so every import inside is byte-identical) because the local
// API server must reach this behavior WITHOUT importing from src/cli/. CLI, adversary, and the HTTP
// server now all consume this one module: conversation, completion, extraction-recovery, generation and
// honesty behavior exist exactly once.
//
// It has no AnthropicLlmClient, no readline, no node:http and no React — tests drive it with stubs and
// CI stays hermetic.
//
// The #47 contract this module owns: a failed generation NEVER ends the session. The transcript is
// preserved, the user gets a plain-language message (recoveryMessage — no stack trace), and the loop
// continues: rephrase, add information, /done to retry generation, or /quit to leave deliberately.
// Fail-honest (the extraction rejection was CORRECT) must be fail-recoverable (the session survives it).

import type { ConversationModule, Transcript } from '../modules/conversation/conversation-module';
import { ExtractionValidationError } from '../modules/conversation/conversation-module';
import { enforceAssurancePolicy } from './electrical-assurance';
import { resolveCompletionAction } from '../modules/conversation/completion-judgment';
import type { CompletionJudgment, Requirements } from '../shared/models';
import type { RecommendationResult, Recommender } from '../modules/recommend/recommender';
import type { ComponentSearchProvider } from '../modules/search/component-search-provider';
import { renderArtifactText } from '../presentation/render-text';
import { BudgetExceededError } from '../shared/llm/usage-meter';

/** The ok-arm carries the artifact as VALUES (M7 Layer 3) — headless callers never parse printed output. */
export type GenerateOutcome =
  | { ok: true; requirements: Requirements; rendered: string }
  | { ok: false; invalidTags: string[] };

export interface GenerateDeps {
  conversation: ConversationModule;
  recommender: Recommender;
  provider: ComponentSearchProvider;
}

/**
 * The SESSION-SEAM honesty enrichment (#56): the values a failed extraction rejected are CONVERSATION
 * state, not Requirements, so recommend() cannot know them — they are attached here, at the seam, and
 * render under the unrepresentable heading (deduped against coverage by the presentation model).
 *
 * Extracted as a named function so the local API server's two-step flow (extract, then an explicitly
 * requested generate) applies the IDENTICAL enrichment the CLI's one-step /done applies. The empty case
 * returns the result object UNTOUCHED — that is what keeps a no-recovery artifact byte-identical.
 */
export function enrichWithSessionHonesty(
  result: RecommendationResult,
  priorInvalidTags: string[],
): RecommendationResult {
  return priorInvalidTags.length > 0 ? { ...result, unrepresentable: [...priorInvalidTags] } : result;
}

/**
 * The plain-language recovery wording (#47/#49 — no stack trace, no error-class jargon; NAMES the values
 * when known, states the conversation is intact, and gives the paths forward). `repeat` (#49 gap 3): a
 * second failure never repeats the identical message — it recommends /done, the guaranteed-progress path.
 * Values-unknown (non-enum failure): the generic wording for first AND repeat — the documented boundary
 * (a non-enum failure has no notes fallback, so a /done recommendation there would be false hope).
 */
/**
 * ELECTRICAL-ASSURANCE POLICY on the session seam (the CLI and adversary path). Same enforcement
 * as the API handler: nothing on this path holds a deterministic authorization, so any
 * compatibility claim is unauthorized and is replaced with the neutral unverified sentence before
 * it reaches a transcript. The adversary's "…so that range is safe for the board itself" is
 * exactly the shape this stops.
 */
function assuredReply(reply: string): string {
  return enforceAssurancePolicy(reply).text;
}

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
    // #56: the session seam enriches the result with CONVERSATION honesty state — the accumulated failed
    // extraction values are session knowledge (not Requirements), so they land here, never inside
    // recommend(). The render then shows them under the unrepresentable heading (deduped vs coverage).
    const enriched = enrichWithSessionHonesty(result, priorInvalidTags);
    const rendered = renderArtifactText(enriched);
    print(rendered);
    return { ok: true, requirements, rendered };
  } catch (err) {
    // The budget cap must escape THIS catch-all: swallowed here it would become an ordinary recovery
    // message and the session would keep spending — an infinite paid loop under an LLM driver.
    if (err instanceof BudgetExceededError) throw err;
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
 * How the session ended (M7 Layer 3 — total over every exit path):
 *  - 'artifact': generation succeeded on a user-driven termination (/done, judged-done, or a genuine
 *    "generate it").
 *  - 'turn-capped': the maxUserTurns cap injected the override and the forced generation succeeded —
 *    judgeable, but the termination was forced, not the user's.
 *  - 'extraction-failed-recovered': the cap-forced generation failed; the session ended honestly with the
 *    #47/#49 recovery messaging instead of looping (only reachable with a cap — the CLI loops forever).
 *  - 'budget-stopped': a metered call crossed the hard dollar cap (BudgetExceededError); the partial
 *    transcript is preserved.
 *  - 'quit': the deliberate /quit exit (the CLI path; adversary personas are forbidden slash-commands,
 *    but a driver emitting one is recorded honestly).
 */
export type SessionOutcome = 'artifact' | 'turn-capped' | 'extraction-failed-recovered' | 'budget-stopped' | 'quit';

export interface InterviewSessionResult {
  transcript: Transcript;
  outcome: SessionOutcome;
  /** Present on 'artifact' / 'turn-capped' — the very values generateDesign produced. */
  extractedRequirements?: Requirements;
  renderedArtifact?: string;
  /** Present whenever the #47/#49 recovery FIRED (operator-ratified: the firing is a finding, not
   * plumbing) — the accumulated rejected values, [] when the failure carried none. */
  failedExtractionValues?: string[];
}

export interface InterviewSessionOptions {
  /** After this many real user turns, the session injects the exact override "generate it" as a user
   * turn (it lands in the transcript — judgeable) and forces generation. Absent = no cap (the CLI). */
  maxUserTurns?: number;
}

/**
 * The full interview session: interview loop → generation, repeated until generation succeeds or the
 * user quits. Returns the transcript + a total outcome + the artifact as values (M7 Layer 3 — headless
 * drivers consume the result; the CLI ignores it and passes no options, so its behavior is unchanged).
 * #39 semantics unchanged: one prompt-back per interview; /done and /quit are deterministic overrides
 * that never reach the judgment.
 */
export async function runInterviewSession(
  deps: InterviewSessionDeps,
  io: InterviewIo,
  opts: InterviewSessionOptions = {},
): Promise<InterviewSessionResult> {
  const transcript: Transcript = { turns: [] };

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
  // M7 Layer 3: real user turns consumed; latches once the cap injection has fired.
  let userTurns = 0;
  let capFired = false;

  // The result composer: the recovery FIRING is a finding (operator-ratified), so the accumulated values
  // ride out on every exit path once failureCount > 0 — [] means "fired, values unknown".
  const finish = (
    outcome: SessionOutcome,
    artifact?: { requirements: Requirements; rendered: string },
  ): InterviewSessionResult => ({
    transcript,
    outcome,
    extractedRequirements: artifact?.requirements,
    renderedArtifact: artifact?.rendered,
    failedExtractionValues: failureCount > 0 ? [...accumulatedInvalidTags] : undefined,
  });

  try {
    // Opening assistant turn (empty transcript => the prompt produces the greeting + first question).
    const opening = assuredReply(await deps.nextTurn(transcript));
    transcript.turns.push({ role: 'assistant', content: opening });
    io.say(`assistant: ${opening}\n`);

    for (;;) {
      // ── interview phase ──
      for (;;) {
        // M7 Layer 3 turn cap — checked BEFORE ask() so it fires regardless of the recovering latch
        // (the latch would route a judged turn to the interviewer and never terminate). The EXACT
        // production override string is pushed as a user turn: it lands in the transcript (the adversary
        // judge sees a natural termination request) and, like /done, terminates deterministically with
        // zero LLM calls — the session decides, not the judge seam.
        if (!capFired && opts.maxUserTurns !== undefined && userTurns >= opts.maxUserTurns) {
          capFired = true;
          transcript.turns.push({ role: 'user', content: 'generate it' });
          io.say('\n[turn cap reached — injecting the override: generate it]\n');
          break;
        }
        const line = (await io.ask()).trim();
        if (line === '/quit') {
          return finish('quit'); // deliberate exit — the only way out besides a successful generation
        }
        if (line === '') {
          continue; // re-prompt on an empty line
        }
        if (line === '/done') {
          break; // explicit completion override (not added to the transcript; never reaches the judgment)
        }
        transcript.turns.push({ role: 'user', content: line });
        userTurns += 1;
        if (recovering) {
          recovering = false;
          // #49 gap 2: this ONE turn carries the failure to the interviewer as a system note (grounded, so
          // it can answer "what parts are not fitting?" from the report instead of guessing). The reply
          // enters the transcript, so the note needs no persistence — later turns are note-free (no leak).
          const reply = assuredReply(await deps.nextTurn(transcript, undefined, accumulatedInvalidTags));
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
        const reply = assuredReply(
          await deps.nextTurn(transcript, action === 'prompt-back' ? judgment.missing : undefined),
        );
        transcript.turns.push({ role: 'assistant', content: reply });
        io.say(`\nassistant: ${reply}\n`);
      }

      // ── generation phase (recoverable, #47/#49) ──
      const outcome = await deps.generate(transcript, io.say, accumulatedInvalidTags);
      if (outcome.ok) {
        return finish(capFired ? 'turn-capped' : 'artifact', outcome);
      }
      failureCount += 1;
      accumulatedInvalidTags = [...new Set([...accumulatedInvalidTags, ...outcome.invalidTags])];
      io.say(`\n${recoveryMessage(accumulatedInvalidTags, failureCount >= 2)}\n`);
      if (capFired) {
        // The cap already forced one generation; looping again could never terminate. The recovery
        // messaging above is the honest record — the session ends as a captured recovery outcome.
        return finish('extraction-failed-recovered');
      }
      recovering = true;
    }
  } catch (err) {
    if (err instanceof BudgetExceededError) {
      // The hard dollar cap is a graceful stop, never a crash: the partial transcript is the record.
      return finish('budget-stopped');
    }
    throw err;
  }
}
