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
import { leadBlocker, type PreflightBlocker, type PreflightResult } from '../application/preflight';
import { enforceAssurancePolicy } from '../application/electrical-assurance';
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
  /** The CONVERSATIONAL preflight (#94): the same deterministic assessment, projected for routing.
   *  OPTIONAL — absent, the handoff behaves exactly as it did before this slice. */
  preflight?(
    transcript: Transcript,
    decisions: readonly DecisionRecord[],
  ): Promise<PreflightResult | undefined>;
}

/** Bound on preflights per interview: malformed model behavior can never invoke it forever. */
export const MAX_PREFLIGHT_RUNS = 4;

/**
 * SERVER-ENFORCED ceiling. The run counter arrives from the browser, so a tampering or buggy client
 * could reset it every turn; the transcript cannot be shrunk that way (it is validated and grows
 * monotonically), so it provides a bound the client cannot forge. Past this many carried turns the
 * preflight simply stops running — the handoff proceeds and Requirements Review, which recomputes
 * everything anyway, remains the authority.
 */
export const PREFLIGHT_TRANSCRIPT_CEILING = 24;

/**
 * Decide whether a preflight blocker should hold the handoff, honoring the loop governance:
 *   - a blocker whose fingerprint was ALREADY put to the person never asks again;
 *   - catalog-resolvable blockers never hold the conversation at all;
 *   - the run counter bounds the whole mechanism.
 * Pure routing over the deterministic result; it cannot reclassify or resolve anything.
 */
export async function routePreflight(
  deps: ApiDeps,
  transcript: Transcript,
  decisions: readonly DecisionRecord[],
  carriedInput: { askedFingerprints: string[]; runs: number },
): Promise<{
  blocker?: PreflightBlocker;
  preflight: { askedFingerprints: string[]; runs: number };
  /** AUTHORITATIVE: whether the Review handoff may be offered right now. */
  mayOfferReview: boolean;
}> {
  let carried = carriedInput;
  // Normalize the untrusted counter (a negative/NaN/absent value can never buy extra runs) and
  // apply the server-side transcript ceiling, which no client field can reset.
  const runs = Number.isFinite(carried.runs) && carried.runs > 0 ? Math.floor(carried.runs) : 0;
  const normalized = { askedFingerprints: [...carried.askedFingerprints], runs };
  if (
    deps.session?.preflight === undefined ||
    runs >= MAX_PREFLIGHT_RUNS ||
    transcript.turns.length > PREFLIGHT_TRANSCRIPT_CEILING
  ) {
    return { preflight: normalized, mayOfferReview: true };
  }
  carried = normalized;
  let result: PreflightResult | undefined;
  try {
    result = await deps.session.preflight(transcript, decisions);
  } catch {
    // Preflight is advisory plumbing: a failure never blocks the handoff and never fakes a pass.
    return { preflight: { ...carried, runs: carried.runs + 1 }, mayOfferReview: true };
  }
  const next = { askedFingerprints: [...carried.askedFingerprints], runs: carried.runs + 1 };
  if (result === undefined || result.mayOfferReview) {
    return { preflight: next, mayOfferReview: true };
  }
  const blocker = leadBlocker(result);
  // An unchanged blocker already raised once must NOT produce the same question again — the
  // conversation moves on and the blocker rides into review visibly instead.
  if (blocker === undefined || next.askedFingerprints.includes(blocker.fingerprint)) {
    // asked once already: the blocker is CARRIED — review opens with it visible, still ungeneratable
    return { preflight: next, mayOfferReview: true };
  }
  next.askedFingerprints.push(blocker.fingerprint);
  // first presentation: the handoff is withheld while the conversation does its one turn of work
  return { blocker, preflight: next, mayOfferReview: false };
}

/** The one-turn instruction the interviewer receives for a preflight blocker. Wording is chosen
 *  deterministically by OWNERSHIP — the model never picks the framing. */
export function preflightInstruction(blocker: PreflightBlocker): string {
  if (blocker.ownership === 'design-incompatible') {
    return `${blocker.explanation}. This is a deterministic conflict in the design as described, not a preference: explain it plainly in one or two sentences and ask which of THEIR OWN choices they want to change (for example the power source, the board, or the connection they asked for). Never insert a regulator, board, rail, converter, or source they did not ask for, never describe any alternative as safe, suitable, or guaranteed, and do not tell them the design is ready for review.`;
  }
  return `${blocker.explanation}`;
}

export interface ApiDeps {
  /** The resolved model id. Reported by /api/capabilities; never a credential. */
  model: string;
  /** Whether a provider credential is configured. The credential itself never enters this module. */
  keyConfigured: boolean;
  /** ABSENT when no credential is configured — the server still starts, endpoints answer `no-api-key`. */
  session?: ApiSessionDeps;
  /** Local diagnostic capture (#94) — OPTIONAL and observational. Its failures are swallowed by
   *  the recorder; no safety verdict ever depends on it. */
  diagnostics?: {
    /** An unsupported electrical-assurance sentence was replaced (structured, prose-free). */
    onAssuranceViolation?(violation: { code: string; matchedPatterns: number; hadAuthorization: boolean }): void;
    onReviewBlocked?(
      requirements: Requirements,
      decisions: readonly DecisionRecord[],
      blockers: readonly { code: string; ownership: string; subject?: string; message: string }[],
    ): void;
  };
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
  /** The one-turn preflight instruction threaded to the interviewer (never persisted). */
  let preflightNote: string | undefined;
  // The contradiction gate: an ACTIVE contradiction blocks ready-for-review no matter what the
  // judgment said — the interviewer is asked for ONE targeted clarification instead (the ledger the
  // prompt renders carries the contradiction). Deterministic, fail-closed; efficiency never
  // overrides a required clarification.
  if (action === 'terminate' && activeContradictions(decisions).length > 0) {
    action = 'continue';
  }

  // CONVERSATIONAL PREFLIGHT (#94): before offering the handoff, consult the SAME deterministic
  // assessment Requirements Review will run. It designs nothing and authorizes nothing — it only
  // routes. A blocker the person can still act on (or a proven design conflict) keeps the
  // conversation going with ONE targeted question instead of bouncing them into review and back.
  // ALWAYS-ON (operator ruling): the deterministic preflight runs after EVERY user turn, exactly
  // once per request — not only when the model announces it is finished. Waiting for the judge let
  // a proven incompatibility (4.8–6.2 V straight to a WROOM-32's 3.6 V VDD) sail past the
  // conversation and surface only in review. The SERVER's result is authoritative for whether the
  // Review handoff may be offered; the model never decides it.
  let preflightState = state.preflight ?? { askedFingerprints: [], runs: 0 };
  let mayOfferReview = true;
  if (deps.session.preflight !== undefined) {
    const routed = await routePreflight(deps, transcript, decisions, preflightState);
    preflightState = routed.preflight;
    mayOfferReview = routed.mayOfferReview;
    if (routed.blocker !== undefined) {
      action = 'continue';
      preflightNote = preflightInstruction(routed.blocker);
    }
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
      preflight: preflightState,
      mayOfferReview,
    };
    delete ready.missing;
    const body: TurnResponse = { ok: true, reply: READY_FOR_REVIEW_MESSAGE, state: ready };
    return { status: 200, body };
  }

  const promptBack = action === 'prompt-back';

  let reply: string;
  try {
    reply = await deps.session.nextTurn(
      // The preflight note replaces the #39 prompt-back for this turn: both are the same
      // "ask ONE thing about what is missing" affordance, and only one can apply.
      transcript,
      preflightNote ?? (promptBack ? judgment.missing : undefined),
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

  // ELECTRICAL-ASSURANCE POLICY: unsupported compatibility language is replaced with the neutral
  // unverified sentence before the text is returned. Nothing here authorizes a claim — only a
  // deterministic assessment can, and none is in hand on this path — so every such sentence is
  // unauthorized by construction. Enforced in code because prompt wording did not hold live.
  const enforced = enforceAssurancePolicy(reply);
  if (enforced.violation !== undefined) {
    deps.diagnostics?.onAssuranceViolation?.(enforced.violation);
    reply = enforced.text;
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
    preflight: preflightState,
    mayOfferReview,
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

  // REVIEW-BYPASS GUARD (operator ruling): the review endpoint is directly reachable, so the
  // handoff decision is recomputed HERE too — a browser claiming it may review cannot construct a
  // review document while a blocker is still on its first presentation. The conversation gets the
  // deterministic routing back instead, and nothing is navigated.
  if (deps.session.preflight !== undefined) {
    const routed = await routePreflight(
      deps,
      transcript,
      state.decisions ?? [],
      state.preflight ?? { askedFingerprints: [], runs: 0 },
    );
    if (!routed.mayOfferReview && routed.blocker !== undefined) {
      return errorResult(
        'bad-request',
        `The requirements review is not available yet: ${routed.blocker.explanation}. Answer that in the conversation first.`,
        { state: { ...state, preflight: routed.preflight, mayOfferReview: false } },
      );
    }
  }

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

  // DIAGNOSTIC CAPTURE (#94, local only, off unless FABRICIUS_DIAGNOSTICS=1): a review that
  // carries blockers is exactly the state worth reproducing later. Observational — the recorder
  // swallows its own failures and nothing here changes the assessment.
  if (eligibility.blockers.length > 0) {
    deps.diagnostics?.onReviewBlocked?.(requirements, state.decisions ?? [], eligibility.blockers);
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
