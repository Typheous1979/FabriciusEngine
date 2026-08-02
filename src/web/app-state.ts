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
  requirements?: Requirements;
  review?: RequirementsReviewModel;
  design?: DesignPresentationModel;
}

export type AppAction =
  | { type: 'user-said'; content: string }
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
};

/** Project the store onto the wire shape. The single place the carried state is assembled. */
export function continuationOf(state: AppState): ContinuationState {
  const carried: ContinuationState = {
    transcript: { turns: [...state.turns] },
    invalidTags: [...state.invalidTags],
    extractionFailed: state.extractionFailed,
    promptedBack: state.promptedBack,
    interpretation: state.interpretation,
  };
  if (state.missing !== undefined) carried.missing = state.missing;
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
  };
}

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'user-said':
      return { ...state, turns: [...state.turns, { role: 'user', content: action.content }] };
    case 'busy':
      // starting new work clears a stale error alongside the busy flag
      return { ...state, busy: action.value, error: action.value ? undefined : state.error };
    case 'failed':
      // NON-DESTRUCTIVE: the transcript and every prior artifact survive. A recoverable failure may
      // carry updated continuation context (the #47/#49 rejected values) — folded in, never a reset.
      return {
        ...(action.state === undefined ? state : applyContinuation(state, action.state)),
        busy: false,
        error: action.error,
      };
    case 'continued':
      return { ...applyContinuation(state, action.state), busy: false, error: undefined };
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
