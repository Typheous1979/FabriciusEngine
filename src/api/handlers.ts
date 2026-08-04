// The API HANDLERS — pure functions from a validated request to a validated response. No node:http, no
// sockets, no provider construction, no environment reads: everything they need arrives through
// injected seams, so every behavior below (limits, redaction, no-key, recovery, explicit generation) is
// provable in deterministic, network-free, credential-free tests.
//
// Two rules bind this module:
//  1. NO DOMAIN LOGIC LIVES HERE. Conversation, completion, extraction-recovery, generation and honesty
//     behavior come from the neutral application seam and the shared modules — the handlers only route,
//     validate, carry state, and REDACT. `enrichWithSessionHonesty` and `recoveryMessage` are imported
//     from src/application/interview-session.ts so the HTTP path and the CLI path cannot drift.
//  2. NOTHING FROM AN EXCEPTION REACHES THE WIRE. A caught error is classified into one closed-vocabulary
//     code and answered with an AUTHORED message (contract.SAFE_MESSAGES or the #47/#49 recovery
//     wording). Provider payloads, stack traces, environment values and keys never leave this boundary.

import type { Transcript } from '../modules/conversation/conversation-module';
import { ExtractionValidationError } from '../modules/conversation/conversation-module';
import { READY_FOR_REVIEW_MESSAGE, resolveCompletionAction } from '../modules/conversation/completion-judgment';
import {
  containsInaccessibleEvidenceRequest,
  containsPlaceholderLeak,
  containsPromptScaffolding,
} from '../modules/conversation/interviewer';
import {
  activeContradictions,
  inferredFamilyDecisions,
  mergeDecisions,
  resolveAffirmations,
  resolveNonAnswers,
  resolveReaffirmations,
} from '../modules/conversation/decision-ledger';
import {
  sanitizeDecisionRecords,
  type DecisionRecord,
} from '../shared/models/conversation-decisions';
import type { GenerationEligibility } from '../application/generation-eligibility';
import type { CompletionJudgment, Requirements } from '../shared/models';
import { validateRequirements } from '../shared/models';
import type { RecommendationResult } from '../modules/recommend/recommender';
import { enrichWithSessionHonesty, recoveryMessage } from '../application/interview-session';
import { requirementsReviewModel, designPresentationModel } from '../presentation/presentation-model';
import {
  errorEnvelope,
  validateExtractRequest,
  validateGenerateRequest,
  validateTurnRequest,
  SAFE_MESSAGES,
  type ApiErrorCode,
  type CapabilitiesResponse,
  type ContinuationState,
  type ErrorEnvelope,
  type ExtractResponse,
  type GenerateResponse,
  type TurnResponse,
} from './contract';

/** The application seams a live handler needs — wired in runtime-deps.ts, stubbed in tests. */
export interface ApiSessionDeps {
  /** The interviewer turn (missing = the #39 prompt-back; extractionFailed = the #49 grounded note;
   *  decisions = the carried decision ledger the prompt renders). */
  nextTurn(
    transcript: Transcript,
    missing?: string,
    extractionFailed?: string[],
    decisions?: readonly DecisionRecord[],
  ): Promise<string>;
  /** The per-turn completion + sufficiency judgment (#39). It NEVER triggers generation here. */
  judge(transcript: Transcript): Promise<CompletionJudgment>;
  /** Extraction with the #49 recovery pre-seed and the accepted-decision ledger. Throws
   *  ExtractionValidationError on a recoverable fail. */
  extract(
    transcript: Transcript,
    priorInvalidTags: string[],
    decisions?: readonly DecisionRecord[],
  ): Promise<Requirements>;
  /** The recommender over the reviewed Requirements. */
  recommend(requirements: Requirements): Promise<RecommendationResult>;
  /** The generation-eligibility preflight (application/generation-eligibility): deterministic,
   *  catalog-backed, designs NOTHING. Consumed at extract time (review display) and generate time
   *  (the refusal gate). */
  eligibility(requirements: Requirements): Promise<GenerationEligibility>;
}

export interface ApiDeps {
  /** The resolved model id. Reported by /api/capabilities; never a credential. */
  model: string;
  /** Whether a provider credential is configured. The credential itself never enters this module. */
  keyConfigured: boolean;
  /** ABSENT when no credential is configured — the server still starts, endpoints answer `no-api-key`. */
  session?: ApiSessionDeps;
}

export interface HandlerResult {
  status: number;
  body: CapabilitiesResponse | TurnResponse | ExtractResponse | GenerateResponse | ErrorEnvelope;
}

const STATUS_BY_CODE: Record<ApiErrorCode, number> = {
  'bad-request': 400,
  'too-large': 413,
  'too-many-turns': 413,
  'extraction-invalid': 422,
  'generation-blocked': 409,
  'no-api-key': 503,
  'provider-unavailable': 502,
  'model-output-invalid': 502,
  'recommendation-failed': 500,
  'server-unavailable': 503,
};

export function errorResult(
  code: ApiErrorCode,
  message: string = SAFE_MESSAGES[code],
  extra: { invalidTags?: string[]; state?: ContinuationState } = {},
): HandlerResult {
  return { status: STATUS_BY_CODE[code], body: errorEnvelope(code, message, extra) };
}

/**
 * Classify a thrown provider error WITHOUT reading its payload into the response. The AnthropicLlmClient
 * throws its own two structural failures with a stable `AnthropicLlmClient.` message prefix (a
 * refusal, and a missing tool_use block) — those are MODEL OUTPUT problems. Everything else that escapes
 * the SDK (transport, auth, rate limits, 5xx) is treated as the provider being unavailable. Only the
 * classification crosses the boundary; the message never does.
 */
export function classifyProviderError(err: unknown): 'model-output-invalid' | 'provider-unavailable' {
  const message = err instanceof Error ? err.message : '';
  return message.startsWith('AnthropicLlmClient.') ? 'model-output-invalid' : 'provider-unavailable';
}

// ---- GET /api/capabilities -------------------------------------------------------------------------

/**
 * The runtime's self-declaration. It answers even with NO credential configured — that is the whole
 * point: the browser learns `keyConfigured: false` and says so honestly instead of guessing, and the
 * LLM-backed endpoints then answer `no-api-key` rather than the process failing at startup.
 */
export function handleCapabilities(deps: ApiDeps): HandlerResult {
  const body: CapabilitiesResponse = {
    mode: 'local-live',
    supportsFreeForm: true,
    keyConfigured: deps.keyConfigured,
    model: deps.model,
  };
  return { status: 200, body };
}

// ---- POST /api/turn --------------------------------------------------------------------------------

/**
 * ONE assistant reply for the carried transcript, plus the continuation state to carry forward.
 *
 * The completion judgment runs (it is what supplies the #39 prompt-back's missing-requirement context)
 * but it can NEVER cause a recommendation: this handler has no generation path at all. A judged
 * "terminate" only clears the prompt-back context — the operator still has to ask for generation.
 */
export async function handleTurn(deps: ApiDeps, rawBody: unknown): Promise<HandlerResult> {
  const request = validateTurnRequest(rawBody);
  if (!request.ok) return errorResult(request.code, request.message);
  if (deps.session === undefined) return errorResult('no-api-key');

  const state = request.value.state;
  const transcript: Transcript = { turns: [...state.transcript.turns] };

  let judgment: CompletionJudgment;
  try {
    judgment = await deps.session.judge(transcript);
  } catch (err) {
    return errorResult(classifyProviderError(err));
  }

  // Decision continuity (feat/conversation-efficiency), all deterministic: merge the judgment's
  // sanitized per-turn delta into the carried ledger, then resolve a bare affirmation ("yes",
  // "sounds good", "use your recommendation") into acceptance of the MOST RECENT pending proposal —
  // acceptance never depends on model behavior.
  const lastUser = [...transcript.turns].reverse().find((t) => t.role === 'user')?.content ?? '';
  // Evidence-bearing controller references ("ESP32 VDD") settle the family BEFORE the judge's
  // delta merges — an explicit judge decision (e.g. the exact module) still overrides it.
  let decisions: DecisionRecord[] = mergeDecisions(
    state.decisions ?? [],
    inferredFamilyDecisions(lastUser, state.decisions ?? []),
  );
  decisions = mergeDecisions(decisions, sanitizeDecisionRecords(judgment.decisions));
  decisions = resolveAffirmations(decisions, lastUser);
  // Reaffirmation ("X instead of Y" naming the accepted X): drops a falsely-reported
  // contradiction and records the alternative as rejected — no clarification question.
  decisions = resolveReaffirmations(decisions, lastUser);
  // Ask-once closure: a bare non-answer ("I don't know", "you pick") to an ASKED topic makes it
  // UNRESOLVED — recorded honestly and never asked again. This is what stops an unobtainable fact
  // (the adversary's exact-board deadlock) from consuming the interview.
  decisions = resolveNonAnswers(decisions, lastUser);

  let action = resolveCompletionAction(judgment, state.promptedBack);
  // The contradiction gate: an ACTIVE contradiction blocks ready-for-review no matter what the
  // judgment said — the interviewer is asked for ONE targeted clarification instead (the ledger the
  // prompt renders carries the contradiction). Deterministic, fail-closed; efficiency never
  // overrides a required clarification.
  if (action === 'terminate' && activeContradictions(decisions).length > 0) {
    action = 'continue';
  }

  // BLOCKER 1 — the structured completion handoff. When the SHARED judgment terminates, the answer is
  // the authored neutral message and readyForReview:true: no interviewer call (so the model never gets
  // a chance to teach "generate it" here), no typed command, and the operator's next step is the
  // Review requirements ACTION. Generation stays exactly where it was: behind Requirements Review.
  if (action === 'terminate') {
    const ready: ContinuationState = {
      ...state,
      transcript: {
        turns: [...transcript.turns, { role: 'assistant', content: READY_FOR_REVIEW_MESSAGE }],
      },
      extractionFailed: false,
      readyForReview: true,
      decisions,
    };
    delete ready.missing;
    const body: TurnResponse = { ok: true, reply: READY_FOR_REVIEW_MESSAGE, state: ready };
    return { status: 200, body };
  }

  const promptBack = action === 'prompt-back';

  let reply: string;
  try {
    reply = await deps.session.nextTurn(
      transcript,
      promptBack ? judgment.missing : undefined,
      state.extractionFailed ? state.invalidTags : undefined,
      decisions,
    );
  } catch (err) {
    return errorResult(classifyProviderError(err));
  }

  // BLOCKER 2 — fail-closed scaffolding guard: a reply carrying recognizable internal scaffolding
  // (role labels, the folded prompt's closing instruction) is CORRUPTED MODEL OUTPUT. It is rejected
  // honestly — never sanitized-and-accepted, never committed, never rendered. The browser keeps the
  // pending message as failed/retryable and the committed transcript does not move. A bracketed
  // literal placeholder (<UNKNOWN>, [TBD]) is the same corrupted-output class.
  if (
    containsPromptScaffolding(reply) ||
    containsPlaceholderLeak(reply) ||
    containsInaccessibleEvidenceRequest(reply)
  ) {
    return errorResult('model-output-invalid');
  }

  const next: ContinuationState = {
    ...state,
    transcript: { turns: [...transcript.turns, { role: 'assistant', content: reply }] },
    promptedBack: state.promptedBack || promptBack,
    // The #49 grounded note is a ONE-TURN affordance: it has now been delivered, so it does not repeat.
    extractionFailed: false,
    // A non-terminating turn is by definition not ready; the judgment re-decides every turn.
    readyForReview: false,
    decisions,
  };
  if (promptBack && judgment.missing !== undefined) {
    next.missing = judgment.missing;
  } else {
    delete next.missing;
  }

  const body: TurnResponse = { ok: true, reply, state: next };
  return { status: 200, body };
}

// ---- POST /api/extract -----------------------------------------------------------------------------

/**
 * Transcript + recovery context -> validated Requirements AND the canonical RequirementsReviewModel.
 * The SERVER composes the review model: the browser is never handed raw Requirements to reconstruct
 * domain decisions from.
 *
 * A recoverable validation failure (#47/#49) answers `extraction-invalid` carrying the rejected values,
 * the SAME novice-readable recovery wording the CLI prints (imported, never re-typed), and the updated
 * continuation state — so the browser keeps its transcript and the next attempt is pre-seeded.
 */
export async function handleExtract(deps: ApiDeps, rawBody: unknown): Promise<HandlerResult> {
  const request = validateExtractRequest(rawBody);
  if (!request.ok) return errorResult(request.code, request.message);
  if (deps.session === undefined) return errorResult('no-api-key');

  const state = request.value.state;
  const transcript: Transcript = { turns: [...state.transcript.turns] };

  let requirements: Requirements;
  try {
    requirements = await deps.session.extract(transcript, state.invalidTags, state.decisions);
  } catch (err) {
    if (err instanceof ExtractionValidationError) {
      const invalidTags = [...new Set([...state.invalidTags, ...err.invalidTags])];
      const repeat = state.extractionFailed;
      const recovered: ContinuationState = { ...state, invalidTags, extractionFailed: true };
      return errorResult('extraction-invalid', recoveryMessage(invalidTags, repeat), {
        invalidTags,
        state: recovered,
      });
    }
    return errorResult(classifyProviderError(err));
  }

  // The generation-eligibility preflight (catalog-backed, designs nothing): its catalog-verified
  // blockers ride INTO the review model, so the review screen shows the exact verdict — an
  // unverifiable conversion claim blocks HERE, visibly, not silently at generation time.
  let eligibility: GenerationEligibility;
  try {
    eligibility = await deps.session.eligibility(requirements);
  } catch (err) {
    return errorResult(classifyProviderError(err));
  }

  const next: ContinuationState = { ...state, extractionFailed: false };
  const body: ExtractResponse = {
    ok: true,
    requirements,
    review: requirementsReviewModel(requirements, {
      // Verbatim user input ONLY — the provenance rule the review model depends on.
      yourWords: transcript.turns.filter((t) => t.role === 'user').map((t) => t.content),
      extraUnresolvedItems: eligibility.catalogBlockers,
      // A satisfied chain's resolved holder/regulator identities — review shows the exact catalog
      // parts the person's words resolved to (nothing is placed here; identity display only).
      resolvedPower: eligibility.resolvedPower,
    }),
    state: next,
  };
  return { status: 200, body };
}

// ---- POST /api/generate ----------------------------------------------------------------------------

/**
 * The EXPLICIT generation step — reachable only by its own request, never as a side effect of a turn or
 * an extraction. The submitted Requirements are re-validated against the ajv schema (the single source
 * in src/shared/models, never a copy) before any recommender work, and the SERVER composes the canonical
 * DesignPresentationModel so the browser never derives a domain decision from a raw result.
 */
export async function handleGenerate(deps: ApiDeps, rawBody: unknown): Promise<HandlerResult> {
  const request = validateGenerateRequest(rawBody);
  if (!request.ok) return errorResult(request.code, request.message);
  if (deps.session === undefined) return errorResult('no-api-key');

  const requirements = request.value.requirements;
  const validation = validateRequirements(requirements);
  if (!validation.valid) {
    return errorResult(
      'bad-request',
      'These requirements are not a valid Requirements object, so no design was generated.',
    );
  }

  // The generation gates are enforced HERE as well as in the browser. A gate that lives only in the
  // UI is an assumption about the client, not a guarantee: this endpoint is reachable directly, and
  // generating over a contradicted interpretation or an ineligible power chain is exactly what the
  // product promises never to do.
  if (request.value.state?.interpretation === 'contradicted') {
    return errorResult(
      'bad-request',
      'No design was generated: the interpretation of this project is contradicted. Resolve it in the conversation first.',
    );
  }
  // The SAME shared preflight the review consumed — recomputed, never trusted from the client. An
  // ineligible state is refused with the typed code BEFORE any recommender work: no design artifact
  // is constructed, none is returned.
  let eligibility: GenerationEligibility;
  try {
    eligibility = await deps.session.eligibility(requirements);
  } catch (err) {
    return errorResult(classifyProviderError(err));
  }
  if (!eligibility.eligible) {
    return errorResult(
      'generation-blocked',
      `No design was generated: ${eligibility.blockers.map((b) => b.message).join('; ')}.`,
    );
  }

  // The carried recovery values are optional here: when present they ride into the artifact through the
  // SAME session-seam enrichment the CLI uses (#56), so an unrepresentable part stays visible.
  const priorInvalidTags = request.value.state?.invalidTags ?? [];

  let result: RecommendationResult;
  try {
    result = await deps.session.recommend(requirements);
  } catch {
    return errorResult('recommendation-failed');
  }

  const body: GenerateResponse = {
    ok: true,
    design: designPresentationModel(enrichWithSessionHonesty(result, priorInvalidTags)),
  };
  return { status: 200, body };
}
