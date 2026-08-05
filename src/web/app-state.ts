// The web app-state machine (Phase 1 UX Foundation; evolved by the local runtime bridge): a PURE
// reducer over the three product states — conversation → review → result — with transition GUARDS (a
// screen is reachable only with its data present; out-of-order actions are ignored, never corrupting).
//
// This reducer IS the browser-carried continuation state, held flat. `continuationOf` projects it onto
// the wire shape the API contract validates, and `applyContinuation` folds a server-returned state back
// in. There is no second copy of the transcript and no hidden session anywhere: one store, one
// projection, both pure.
//
// INTERPRETATION (confirmed | contradicted | unresolved) is part of that carried state. "This is not my
// project" marks the interpretation contradicted and returns to conversation; while contradicted,
// generation is blocked everywhere; a FRESH extraction resolves the contradiction back to 'unresolved'.
//
// FAILURE IS NON-DESTRUCTIVE: a 'failed' action never touches the transcript, the requirements, or the
// review model. A provider or server failure must leave the operator exactly where they were.
//
// Async work lives in the shell; this module holds no IO, no React beyond types, no runtime imports.

import type { TranscriptTurn } from '../modules/conversation/conversation-module';
import type { ApiErrorCode, ContinuationState, Interpretation } from '../api/contract';
import type { Requirements } from '../shared/models/requirements';
import type { DecisionRecord } from '../shared/models/conversation-decisions';
import type {
  RequirementsReviewModel,
  DesignPresentationModel,
} from '../presentation/presentation-model';

export type Screen = 'conversation' | 'review' | 'result';
export type { Interpretation };

export interface RuntimeError {
  code: ApiErrorCode;
  message: string;
}

/**
 * An optimistic PENDING turn (local-live): the operator's submitted message, displayed immediately but
 * kept STRICTLY APART from the committed transcript — `turns` is server-authoritative and only ever
 * updates from a runtime-returned continuation state (the no-key correction's invariant). On success
 * the pending turn vanishes, replaced by the validated server transcript; on failure it stays visible,
 * marked 'failed' with the honest error, retryable — and the committed transcript and continuation
 * state have not moved at all.
 */
export interface PendingTurn {
  content: string;
  status: 'pending' | 'failed';
  /** ms epoch at submission — supplied by the shell so the reducer stays pure. */
  startedAt: number;
  /** The honest failure, present exactly when status is 'failed'. */
  error?: RuntimeError;
}

export interface AppState {
  screen: Screen;
  /** The complete transcript — the carried conversation. */
  turns: TranscriptTurn[];
  busy: boolean;
  error?: RuntimeError;
  interpretation: Interpretation;
  /** Extraction-recovery context (#49): values a prior extraction rejected. */
  invalidTags: string[];
  /** Missing-requirement context for the next interviewer turn (#39). */
  missing?: string;
  /** The last extraction failed — the next turn carries the grounded note exactly once. */
  extractionFailed: boolean;
  /** #39: one sufficiency prompt-back per interview. */
  promptedBack: boolean;
  /** Server-authoritative completion handoff (blocker 1): emphasize Review requirements when true. */
  readyForReview: boolean;
  requirements?: Requirements;
  review?: RequirementsReviewModel;
  design?: DesignPresentationModel;
  /** The carried decision ledger (PR #93). Browser-carried CONTINUITY only — never evidence: the
   *  server re-derives every verdict from Requirements, and these records merely stop settled
   *  topics from being re-asked. */
  decisions?: DecisionRecord[];
  /** Carried preflight continuity (#94): blocker fingerprints already put to the person and the
   *  bounded run count. Never authority — the server recomputes preflight every turn. */
  preflight?: { askedFingerprints: string[]; runs: number };
  /** SERVER-AUTHORITATIVE handoff availability. The Review control reads THIS, never the
   *  assistant's wording (operator manual review: the button was usable while the server said the
   *  first blocker presentation had to stay in Conversation). */
  mayOfferReview?: boolean;
  /** The optimistic local-live pending turn. Absent in the demo and whenever nothing is in flight. */
  pending?: PendingTurn;
}

/**
 * The CONTINUITY fields: every ContinuationState key the browser must round-trip verbatim, in one
 * typed place. `continuationOf` and `applyContinuation` both derive from this list, so adding a
 * field to the shared contract can no longer be silently forgotten by one side of the round trip
 * (the defect that made the PR #93 decision ledger and the #94 preflight state vanish on every
 * browser turn). tests/web-app-state.test.ts locks the list against the contract's own shape.
 *
 * `transcript` and `interpretation` are deliberately NOT here: the transcript is projected from
 * `turns`, and the interpretation is the operator's own judgement, never taken from the wire.
 */
export const CARRIED_CONTINUATION_FIELDS = [
  'invalidTags',
  'missing',
  'extractionFailed',
  'promptedBack',
  'readyForReview',
  'decisions',
  'preflight',
  'mayOfferReview',
] as const satisfies readonly (keyof ContinuationState)[];

export type AppAction =
  | { type: 'user-said'; content: string }
  | { type: 'turn-submitted'; content: string; startedAt: number }
  | { type: 'busy'; value: boolean }
  | { type: 'failed'; error: RuntimeError; state?: ContinuationState }
  | { type: 'continued'; state: ContinuationState }
  | { type: 'reviewed'; requirements: Requirements; review: RequirementsReviewModel; state: ContinuationState }
  | { type: 'generated'; design: DesignPresentationModel }
  | { type: 'not-my-project' }
  | { type: 'back-to-conversation' }
  | { type: 'back-to-review' };

export const initialAppState: AppState = {
  screen: 'conversation',
  turns: [],
  busy: false,
  interpretation: 'unresolved',
  invalidTags: [],
  extractionFailed: false,
  promptedBack: false,
  readyForReview: false,
};

/** Project the store onto the wire shape. The single place the carried state is assembled. */
export function continuationOf(state: AppState): ContinuationState {
  const carried: ContinuationState = {
    transcript: { turns: [...state.turns] },
    invalidTags: [...state.invalidTags],
    extractionFailed: state.extractionFailed,
    promptedBack: state.promptedBack,
    interpretation: state.interpretation,
    readyForReview: state.readyForReview,
  };
  if (state.missing !== undefined) carried.missing = state.missing;
  // Continuity carried verbatim. Optional by contract: absent stays absent (legacy clients and
  // replay artifacts without them remain valid, and absence never implies a pass).
  if (state.decisions !== undefined) carried.decisions = state.decisions.map((d) => ({ ...d }));
  if (state.preflight !== undefined) {
    carried.preflight = {
      askedFingerprints: [...state.preflight.askedFingerprints],
      runs: state.preflight.runs,
    };
  }
  if (state.mayOfferReview !== undefined) carried.mayOfferReview = state.mayOfferReview;
  return carried;
}

/**
 * Fold a runtime-returned continuation state back into the store. The INTERPRETATION is deliberately
 * NOT taken from the wire: it records the operator's own judgement about the engine's reading, and a
 * server response must never be able to clear a contradiction the operator raised.
 */
function applyContinuation(state: AppState, carried: ContinuationState): AppState {
  return {
    ...state,
    turns: [...carried.transcript.turns],
    invalidTags: [...carried.invalidTags],
    missing: carried.missing,
    extractionFailed: carried.extractionFailed,
    promptedBack: carried.promptedBack,
    readyForReview: carried.readyForReview,
    // The server is authoritative for both: it merges the ledger and recomputes preflight every
    // turn, so the browser simply adopts what came back (absent => cleared, never invented).
    decisions: carried.decisions?.map((d) => ({ ...d })),
    preflight:
      carried.preflight === undefined
        ? undefined
        : {
            askedFingerprints: [...carried.preflight.askedFingerprints],
            runs: carried.preflight.runs,
          },
    mayOfferReview: carried.mayOfferReview,
  };
}

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'user-said':
      return { ...state, turns: [...state.turns, { role: 'user', content: action.content }] };
    case 'turn-submitted':
      // PURE duplicate-submission guard: while a turn is in flight, a second submission is refused
      // outright. A FAILED pending turn IS replaceable — that is the retry path (same content, fresh
      // clock). The committed transcript is deliberately untouched here.
      if (state.pending?.status === 'pending' || state.busy) {
        return state;
      }
      return {
        ...state,
        pending: { content: action.content, status: 'pending', startedAt: action.startedAt },
        busy: true,
        error: undefined,
      };
    case 'busy':
      // starting new work clears a stale error alongside the busy flag
      return { ...state, busy: action.value, error: action.value ? undefined : state.error };
    case 'failed':
      // NON-DESTRUCTIVE: the transcript and every prior artifact survive. A recoverable failure may
      // carry updated continuation context (the #47/#49 rejected values) — folded in, never a reset.
      // A pending turn is MARKED failed (text kept, honest error attached, retry possible) — never
      // silently dropped, and never committed.
      return {
        ...(action.state === undefined ? state : applyContinuation(state, action.state)),
        busy: false,
        error: action.error,
        pending:
          state.pending?.status === 'pending'
            ? { ...state.pending, status: 'failed', error: action.error }
            : state.pending,
      };
    case 'continued':
      // Success: the validated server-returned transcript IS the record — the pending turn's content
      // arrives inside it exactly once, so the pending surface disappears entirely.
      return { ...applyContinuation(state, action.state), busy: false, error: undefined, pending: undefined };
    case 'reviewed':
      // a FRESH extraction resolves a prior contradiction: interpretation resets to 'unresolved'
      return {
        ...applyContinuation(state, action.state),
        screen: 'review',
        requirements: action.requirements,
        review: action.review,
        interpretation: 'unresolved',
        busy: false,
        error: undefined,
      };
    case 'generated':
      // GUARD: generation is meaningful only off the review screen, and NEVER while contradicted
      if (state.screen !== 'review' || state.interpretation === 'contradicted') {
        return state;
      }
      return { ...state, screen: 'result', design: action.design, interpretation: 'confirmed', busy: false };
    case 'not-my-project':
      // the operator rejected the engine's interpretation: back to conversation, generation blocked
      return { ...state, screen: 'conversation', interpretation: 'contradicted' };
    case 'back-to-conversation':
      return { ...state, screen: 'conversation' };
    case 'back-to-review':
      // GUARD: review needs its model; returning from result keeps the design for a cheap forward hop
      if (state.review === undefined || state.design === undefined) {
        return state;
      }
      return { ...state, screen: 'review' };
  }
}
