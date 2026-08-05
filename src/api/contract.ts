// The SHARED API contract (Phase 1 local runtime bridge) — request/response types, runtime validation,
// the error-code vocabulary, and the request limits, in ONE module consumed by BOTH the browser client
// (src/web/server/) and the server handlers (src/api/handlers.ts). There is deliberately no second
// client-side or server-side schema definition: a divergence between the two is the class of bug this
// module exists to make impossible.
//
// Layering: this module imports TYPES only (transcript, Requirements, the canonical presentation
// models). It has no node:http, no React, no provider SDK and no IO — so the browser can import it
// without pulling a server or a credential path into the bundle.
//
// Why hand-written validators rather than ajv: the domain models keep their ajv schemas (single-sourced
// in src/shared/models, and the server still validates Requirements with THAT validator — never a copy).
// The envelope validators here are pure narrowing functions so the browser bundle carries no validator
// engine, and so identical code runs on both sides of the wire.

import type { TranscriptTurn } from '../modules/conversation/conversation-module';
import type { Requirements } from '../shared/models/requirements';
import type { DecisionRecord } from '../shared/models/conversation-decisions';
import type {
  RequirementsReviewModel,
  DesignPresentationModel,
} from '../presentation/presentation-model';

// ---- transport constants ---------------------------------------------------------------------------

/** The API server binds LOOPBACK ONLY. It is never reachable from outside the machine. */
export const API_HOST = '127.0.0.1';
export const API_PORT = 5177;

/** Vite (0.0.0.0:5176) proxies this prefix to the loopback API server — the browser only ever sees it. */
export const API_PREFIX = '/api';

export const API_PATHS = {
  capabilities: `${API_PREFIX}/capabilities`,
  turn: `${API_PREFIX}/turn`,
  extract: `${API_PREFIX}/extract`,
  generate: `${API_PREFIX}/generate`,
} as const;

// ---- limits (shared constants — enforced by the server BEFORE any provider call) --------------------

/** Maximum accepted JSON request body. Exceeded => `too-large`, read aborted, socket not drained. */
export const MAX_BODY_BYTES = 64 * 1024;
/** Maximum turns in a carried transcript. Exceeded => `too-many-turns`. */
export const MAX_TRANSCRIPT_TURNS = 40;
/** Maximum bytes in any single transcript message. Exceeded => `too-large`. */
export const MAX_MESSAGE_BYTES = 4 * 1024;

const encoder = new TextEncoder();
export const byteLength = (s: string): number => encoder.encode(s).length;

// ---- error vocabulary ------------------------------------------------------------------------------

/**
 * The CLOSED error vocabulary. A handler may only answer with one of these codes; the browser maps each
 * to a novice sentence (src/web/ui-copy.ts). Messages are authored here or by the handlers and must
 * never carry secrets, provider payloads, stack traces, or environment dumps (redaction is enforced by
 * tests/api-handlers.test.ts).
 */
export const API_ERROR_CODES = [
  'no-api-key',
  'provider-unavailable',
  'model-output-invalid',
  'extraction-invalid',
  'recommendation-failed',
  'bad-request',
  'too-large',
  'too-many-turns',
  'generation-blocked',
  'server-unavailable',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/**
 * The REDACTED default message for each code. Server handlers answer with these (or with an
 * equally-authored message such as the #47/#49 recovery wording) — never with a provider payload, a
 * caught error's `.message`, a stack trace, or anything read out of the environment. Authored once here
 * so the redaction rule has a single place to be audited, and so the browser can show the same words
 * when it cannot reach the server at all.
 */
export const SAFE_MESSAGES: Record<ApiErrorCode, string> = {
  'no-api-key':
    'No provider key is configured for the local server, so it cannot run a live conversation. Start it with ANTHROPIC_API_KEY set in the environment.',
  'provider-unavailable':
    'The local server could not reach the model provider. Your conversation is intact — try again.',
  'model-output-invalid':
    'The model returned a response the engine could not use. Your conversation is intact — try again.',
  'extraction-invalid':
    'The conversation could not be converted into a structured requirements list.',
  'recommendation-failed':
    'The design could not be generated from these requirements. Your requirements are intact — try again.',
  'bad-request': 'The local server rejected the request as malformed.',
  'generation-blocked':
    'No design was generated: the requirements are not yet eligible for generation. Resolve the blocking items shown on the requirements review, then try again.',
  'too-large': 'That input is larger than the local server accepts.',
  'too-many-turns': 'This conversation is longer than the local server accepts.',
  'server-unavailable':
    'The local API server is not responding. Your conversation is intact — start it with npm run web:live and try again.',
};

export const isApiErrorCode = (v: unknown): v is ApiErrorCode =>
  typeof v === 'string' && (API_ERROR_CODES as readonly string[]).includes(v);

/**
 * The ONE typed error envelope. `{ok:false, error:{code,message}}` is the invariant shape; the two
 * optional siblings carry the RECOVERABLE extraction detail (#47/#49 semantics over HTTP) without
 * introducing a second envelope: the rejected values, and the continuation state to carry forward so a
 * failure never erases the browser's conversation.
 */
export interface ErrorEnvelope {
  ok: false;
  error: { code: ApiErrorCode; message: string };
  /** `extraction-invalid` only — the values validation rejected, named for the operator. */
  invalidTags?: string[];
  /** `extraction-invalid` only — the continuation state to carry into the next request. */
  state?: ContinuationState;
}

export function errorEnvelope(
  code: ApiErrorCode,
  message: string,
  extra: { invalidTags?: string[]; state?: ContinuationState } = {},
): ErrorEnvelope {
  const envelope: ErrorEnvelope = { ok: false, error: { code, message } };
  if (extra.invalidTags !== undefined) envelope.invalidTags = extra.invalidTags;
  if (extra.state !== undefined) envelope.state = extra.state;
  return envelope;
}

// ---- carried state ---------------------------------------------------------------------------------

export type Interpretation = 'unresolved' | 'confirmed' | 'contradicted';

/**
 * BROWSER-CARRIED, SERVER-VALIDATED continuation state — the deliberate alternative to hidden server
 * sessions. There are no session ids, no server-side session map, no cookies, no database and no
 * transcript persistence in this increment: every request carries everything the next step needs, and
 * the server validates all of it on arrival. A server restart therefore loses nothing the browser holds.
 */
export interface ContinuationState {
  /** The complete conversation so far — the interviewer's whole input. */
  transcript: { turns: TranscriptTurn[] };
  /** Extraction-recovery context (#49): every value a prior extraction rejected, pre-seeding the next. */
  invalidTags: string[];
  /** Missing-requirement context for the NEXT interviewer turn (#39 prompt-back). */
  missing?: string;
  /** True when the last extraction failed — drives the ONE grounded interviewer system note (#49). */
  extractionFailed: boolean;
  /** #39: one sufficiency prompt-back per interview; carried so the server stays stateless. */
  promptedBack: boolean;
  /** Interpretation state: 'contradicted' blocks generation in the browser and is carried for audit. */
  interpretation: Interpretation;
  /** SERVER-AUTHORITATIVE completion handoff (blocker 1): true when the shared judgment terminated —
   *  the web emphasizes Review requirements; no typed command, no extra provider call. Recomputed on
   *  every turn. */
  readyForReview: boolean;
  /** Decision continuity (feat/conversation-efficiency): the CURRENT accepted decisions, pending
   *  proposals, rejections, binding constraints, and unresolved contradictions — browser-carried
   *  like everything else here, merged deterministically per turn, validated on every arrival.
   *  Absent on legacy states (means: empty). */
  decisions?: DecisionRecord[];
  /** Preflight loop governance (#94): the blocker fingerprints already put to the person, and how
   *  many preflights this interview has run. Browser-carried like the rest; the bound stops
   *  malformed model behavior from invoking preflight forever, and the fingerprints stop an
   *  unchanged blocker from asking the same question twice. */
  preflight?: { askedFingerprints: string[]; runs: number };
  /** SERVER-AUTHORITATIVE handoff availability (#94/#95 operator ruling): whether the browser may
   *  offer Review requirements right now. Absent on legacy states => true (prior behavior). The
   *  browser must never derive this from assistant wording, and the server re-decides it on every
   *  turn and again when the review endpoint is called. */
  mayOfferReview?: boolean;
}

export const initialContinuationState = (): ContinuationState => ({
  transcript: { turns: [] },
  invalidTags: [],
  extractionFailed: false,
  promptedBack: false,
  interpretation: 'unresolved',
  readyForReview: false,
});

// ---- requests / responses --------------------------------------------------------------------------

/** GET /api/capabilities — the EXACT shape the operator-facing contract specifies (no envelope). */
export interface CapabilitiesResponse {
  mode: 'local-live';
  supportsFreeForm: true;
  /** Whether a provider credential is configured. The credential itself never crosses this boundary. */
  keyConfigured: boolean;
  model: string;
}

export interface TurnRequest {
  state: ContinuationState;
}

export interface TurnResponse {
  ok: true;
  /** Exactly ONE assistant reply. */
  reply: string;
  /** The continuation state to carry into the next request. */
  state: ContinuationState;
}

export interface ExtractRequest {
  state: ContinuationState;
}

export interface ExtractResponse {
  ok: true;
  requirements: Requirements;
  /** Composed BY THE SERVER — the browser never reconstructs domain decisions from raw Requirements. */
  review: RequirementsReviewModel;
  state: ContinuationState;
}

export interface GenerateRequest {
  /** Requirements already validated at extraction time; re-validated here against the ajv schema. */
  requirements: Requirements;
  /** Optional continuation state — its `invalidTags` ride into the artifact as #56 session honesty. */
  state?: ContinuationState;
}

export interface GenerateResponse {
  ok: true;
  /** Composed BY THE SERVER — the browser never reconstructs it from a raw RecommendationResult. */
  design: DesignPresentationModel;
}

// ---- validation ------------------------------------------------------------------------------------

export type Validated<T> = { ok: true; value: T } | { ok: false; code: ApiErrorCode; message: string };

const fail = (code: ApiErrorCode, message: string): { ok: false; code: ApiErrorCode; message: string } => ({
  ok: false,
  code,
  message,
});

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isStringArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((e) => typeof e === 'string');

// Decision-continuity validation — hand-written like every validator in this module (types-only
// import discipline: the value-level vocabulary lives in shared/models/conversation-decisions, and
// tests/conversation-decisions.test.ts asserts the two stay in lockstep behaviorally).
const DECISION_KIND_VALUES = [
  'decision',
  'proposal',
  'rejection',
  'constraint',
  'contradiction',
  'asked',
  'unresolved',
];
const MAX_STATE_DECISIONS = 40;
const MAX_STATE_DECISION_CHARS = 300;

const isDecisionRecordShape = (v: unknown): v is DecisionRecord =>
  isRecord(v) &&
  typeof v.topic === 'string' &&
  v.topic.length > 0 &&
  v.topic.length <= MAX_STATE_DECISION_CHARS &&
  typeof v.detail === 'string' &&
  v.detail.length > 0 &&
  v.detail.length <= MAX_STATE_DECISION_CHARS &&
  typeof v.kind === 'string' &&
  DECISION_KIND_VALUES.includes(v.kind);

function validateTurns(v: unknown): Validated<TranscriptTurn[]> {
  if (!Array.isArray(v)) return fail('bad-request', 'state.transcript.turns must be an array.');
  if (v.length > MAX_TRANSCRIPT_TURNS) {
    return fail(
      'too-many-turns',
      `This conversation has ${v.length} turns; the local server accepts at most ${MAX_TRANSCRIPT_TURNS}.`,
    );
  }
  const turns: TranscriptTurn[] = [];
  for (const raw of v) {
    if (!isRecord(raw) || (raw.role !== 'user' && raw.role !== 'assistant') || typeof raw.content !== 'string') {
      return fail('bad-request', 'Each transcript turn must be {role: "user"|"assistant", content: string}.');
    }
    if (byteLength(raw.content) > MAX_MESSAGE_BYTES) {
      return fail('too-large', `A single message exceeds the ${MAX_MESSAGE_BYTES}-byte limit.`);
    }
    turns.push({ role: raw.role, content: raw.content });
  }
  return { ok: true, value: turns };
}

export function validateContinuationState(v: unknown): Validated<ContinuationState> {
  if (!isRecord(v)) return fail('bad-request', 'state must be an object.');
  if (!isRecord(v.transcript)) return fail('bad-request', 'state.transcript must be an object.');
  const turns = validateTurns(v.transcript.turns);
  if (!turns.ok) return turns;
  if (!isStringArray(v.invalidTags)) return fail('bad-request', 'state.invalidTags must be a string array.');
  if (v.missing !== undefined && typeof v.missing !== 'string') {
    return fail('bad-request', 'state.missing must be a string when present.');
  }
  if (typeof v.extractionFailed !== 'boolean') {
    return fail('bad-request', 'state.extractionFailed must be a boolean.');
  }
  if (typeof v.promptedBack !== 'boolean') {
    return fail('bad-request', 'state.promptedBack must be a boolean.');
  }
  if (v.interpretation !== 'unresolved' && v.interpretation !== 'confirmed' && v.interpretation !== 'contradicted') {
    return fail('bad-request', 'state.interpretation must be unresolved | confirmed | contradicted.');
  }
  if (v.readyForReview !== undefined && typeof v.readyForReview !== 'boolean') {
    return fail('bad-request', 'state.readyForReview must be a boolean when present.');
  }
  if (v.decisions !== undefined) {
    if (!Array.isArray(v.decisions) || v.decisions.length > MAX_STATE_DECISIONS) {
      return fail(
        'bad-request',
        `state.decisions must be an array of at most ${MAX_STATE_DECISIONS} records.`,
      );
    }
    if (!v.decisions.every(isDecisionRecordShape)) {
      return fail(
        'bad-request',
        'Each decision record must be {topic: string, kind: decision|proposal|rejection|constraint|contradiction, detail: string}.',
      );
    }
  }
  const state: ContinuationState = {
    transcript: { turns: turns.value },
    invalidTags: [...v.invalidTags],
    extractionFailed: v.extractionFailed,
    promptedBack: v.promptedBack,
    interpretation: v.interpretation,
    // Absent on states minted before this field existed — defaults to the safe false.
    readyForReview: v.readyForReview === true,
  };
  if (typeof v.missing === 'string') state.missing = v.missing;
  if (v.decisions !== undefined) {
    state.decisions = (v.decisions as DecisionRecord[]).map((d) => ({
      topic: d.topic,
      kind: d.kind,
      detail: d.detail,
    }));
  }
  if (v.mayOfferReview !== undefined && typeof v.mayOfferReview !== 'boolean') {
    return fail('bad-request', 'state.mayOfferReview must be a boolean when present.');
  }
  if (isRecord(v.preflight)) {
    const asked = v.preflight.askedFingerprints;
    const runs = v.preflight.runs;
    if (!isStringArray(asked) || typeof runs !== 'number' || !Number.isFinite(runs) || runs < 0) {
      return fail('bad-request', 'state.preflight must be {askedFingerprints: string[], runs: number}.');
    }
    state.preflight = { askedFingerprints: [...asked].slice(0, 64), runs };
  }
  if (typeof v.mayOfferReview === 'boolean') state.mayOfferReview = v.mayOfferReview;
  return { ok: true, value: state };
}

export function validateTurnRequest(v: unknown): Validated<TurnRequest> {
  if (!isRecord(v)) return fail('bad-request', 'The request body must be a JSON object.');
  const state = validateContinuationState(v.state);
  return state.ok ? { ok: true, value: { state: state.value } } : state;
}

export function validateExtractRequest(v: unknown): Validated<ExtractRequest> {
  if (!isRecord(v)) return fail('bad-request', 'The request body must be a JSON object.');
  const state = validateContinuationState(v.state);
  return state.ok ? { ok: true, value: { state: state.value } } : state;
}

/**
 * Structural check only: the DOMAIN validity of `requirements` is decided by the ajv validator in
 * src/shared/models (the single source the extraction path already uses). This function never restates
 * the Requirements schema.
 */
export function validateGenerateRequest(v: unknown): Validated<GenerateRequest> {
  if (!isRecord(v)) return fail('bad-request', 'The request body must be a JSON object.');
  if (!isRecord(v.requirements)) return fail('bad-request', 'requirements must be an object.');
  const request: GenerateRequest = { requirements: v.requirements as unknown as Requirements };
  if (v.state !== undefined) {
    const state = validateContinuationState(v.state);
    if (!state.ok) return state;
    request.state = state.value;
  }
  return { ok: true, value: request };
}

export function validateErrorEnvelope(v: unknown): Validated<ErrorEnvelope> {
  if (!isRecord(v) || v.ok !== false || !isRecord(v.error)) {
    return fail('server-unavailable', 'The local server returned a response that is not a valid error envelope.');
  }
  if (!isApiErrorCode(v.error.code) || typeof v.error.message !== 'string') {
    return fail('server-unavailable', 'The local server returned an error with an unrecognised code.');
  }
  const envelope: ErrorEnvelope = { ok: false, error: { code: v.error.code, message: v.error.message } };
  if (isStringArray(v.invalidTags)) envelope.invalidTags = [...v.invalidTags];
  if (v.state !== undefined) {
    const state = validateContinuationState(v.state);
    if (state.ok) envelope.state = state.value;
  }
  return { ok: true, value: envelope };
}

export function validateCapabilitiesResponse(v: unknown): Validated<CapabilitiesResponse> {
  if (!isRecord(v)) return fail('server-unavailable', 'The capabilities response was not an object.');
  if (v.mode !== 'local-live') {
    return fail('server-unavailable', 'The capabilities response did not declare the local-live runtime.');
  }
  if (v.supportsFreeForm !== true) {
    return fail('server-unavailable', 'The capabilities response did not declare free-form support.');
  }
  if (typeof v.keyConfigured !== 'boolean' || typeof v.model !== 'string') {
    return fail('server-unavailable', 'The capabilities response was missing keyConfigured or model.');
  }
  return {
    ok: true,
    value: { mode: 'local-live', supportsFreeForm: true, keyConfigured: v.keyConfigured, model: v.model },
  };
}

export function validateTurnResponse(v: unknown): Validated<TurnResponse> {
  if (!isRecord(v) || v.ok !== true) return fail('server-unavailable', 'The turn response was not a success envelope.');
  if (typeof v.reply !== 'string') return fail('model-output-invalid', 'The turn response carried no assistant reply.');
  const state = validateContinuationState(v.state);
  if (!state.ok) return fail('server-unavailable', 'The turn response carried invalid continuation state.');
  return { ok: true, value: { ok: true, reply: v.reply, state: state.value } };
}

/** Structural response check: the review model is the server's composition, echoed here, never rebuilt. */
function isReviewModel(v: unknown): v is RequirementsReviewModel {
  return (
    isRecord(v) &&
    isRecord(v.purpose) &&
    isRecord(v.controller) &&
    isRecord(v.supply) &&
    Array.isArray(v.functions) &&
    Array.isArray(v.constraints) &&
    Array.isArray(v.unresolved) &&
    typeof v.blocking === 'boolean' &&
    Array.isArray(v.yourWords)
  );
}

function isDesignModel(v: unknown): v is DesignPresentationModel {
  return (
    isRecord(v) &&
    isRecord(v.status) &&
    Array.isArray(v.requiredActions) &&
    Array.isArray(v.parts) &&
    Array.isArray(v.connections) &&
    Array.isArray(v.withheldPower) &&
    Array.isArray(v.omitted) &&
    Array.isArray(v.unaccountedIo) &&
    Array.isArray(v.unrepresentable) &&
    Array.isArray(v.checks) &&
    isRecord(v.headings) &&
    isRecord(v.disclaimers) &&
    typeof v.notChecked === 'string'
  );
}

export function validateExtractResponse(v: unknown): Validated<ExtractResponse> {
  if (!isRecord(v) || v.ok !== true) {
    return fail('server-unavailable', 'The extract response was not a success envelope.');
  }
  if (!isRecord(v.requirements)) {
    return fail('extraction-invalid', 'The extract response carried no requirements.');
  }
  if (!isReviewModel(v.review)) {
    return fail('server-unavailable', 'The extract response carried no requirements-review model.');
  }
  const state = validateContinuationState(v.state);
  if (!state.ok) return fail('server-unavailable', 'The extract response carried invalid continuation state.');
  return {
    ok: true,
    value: {
      ok: true,
      requirements: v.requirements as unknown as Requirements,
      review: v.review,
      state: state.value,
    },
  };
}

export function validateGenerateResponse(v: unknown): Validated<GenerateResponse> {
  if (!isRecord(v) || v.ok !== true) {
    return fail('server-unavailable', 'The generate response was not a success envelope.');
  }
  if (!isDesignModel(v.design)) {
    return fail('recommendation-failed', 'The generate response carried no design presentation model.');
  }
  return { ok: true, value: { ok: true, design: v.design } };
}
