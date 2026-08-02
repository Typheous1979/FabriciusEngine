// The web app-state machine (Phase 1 UX Foundation): a PURE reducer over the three product states —
// conversation → review → result — with transition GUARDS (a screen is reachable only with its data
// present; out-of-order actions are ignored, never corrupting). Async work lives in the shell; this
// module holds no IO, no React beyond types, no dependency on any runtime implementation.

import type { TranscriptTurn } from '../modules/conversation/conversation-module';
import type { Requirements } from '../shared/models/requirements';
import type { RecommendationResult } from '../modules/recommend/recommender';

export type Screen = 'conversation' | 'review' | 'result';

export interface AppState {
  screen: Screen;
  turns: TranscriptTurn[];
  busy: boolean;
  error?: string;
  requirements?: Requirements;
  result?: RecommendationResult;
}

export type AppAction =
  | { type: 'user-said'; content: string }
  | { type: 'assistant-said'; content: string }
  | { type: 'busy'; value: boolean }
  | { type: 'failed'; message: string }
  | { type: 'reviewed'; requirements: Requirements }
  | { type: 'generated'; result: RecommendationResult }
  | { type: 'back-to-conversation' }
  | { type: 'back-to-review' };

export const initialAppState: AppState = {
  screen: 'conversation',
  turns: [],
  busy: false,
};

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'user-said':
      return { ...state, turns: [...state.turns, { role: 'user', content: action.content }] };
    case 'assistant-said':
      return { ...state, turns: [...state.turns, { role: 'assistant', content: action.content }] };
    case 'busy':
      // starting new work clears a stale error alongside the busy flag
      return { ...state, busy: action.value, error: action.value ? undefined : state.error };
    case 'failed':
      return { ...state, busy: false, error: action.message };
    case 'reviewed':
      // reachable from anywhere the user re-extracts; carries its own data by construction
      return { ...state, screen: 'review', requirements: action.requirements, busy: false };
    case 'generated':
      // GUARD: generation is meaningful only off the review screen
      if (state.screen !== 'review') {
        return state;
      }
      return { ...state, screen: 'result', result: action.result, busy: false };
    case 'back-to-conversation':
      return { ...state, screen: 'conversation' };
    case 'back-to-review':
      // GUARD: review needs requirements; returning from result keeps the result for a cheap forward hop
      if (state.requirements === undefined || state.result === undefined) {
        return state;
      }
      return { ...state, screen: 'review' };
  }
}
