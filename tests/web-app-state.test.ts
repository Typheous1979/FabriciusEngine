// The web app-state reducer (Phase 1 UX Foundation) — a PURE state machine for
// conversation → review → result. Transition GUARDS are the point: a screen is reachable only with
// its data present, and out-of-order actions are ignored rather than corrupting state.

import { describe, it, expect } from 'vitest';
import { appReducer, initialAppState, type AppState } from '../src/web/app-state';
import { applyRequirementsDefaults } from '../src/shared/models';
import type { RecommendationResult } from '../src/modules/recommend/recommender';

const requirements = applyRequirementsDefaults({ functions: ['button'] });
const result: RecommendationResult = {
  bom: { lines: [] },
  netlist: { components: [], nets: [] },
  claims: [],
  coverage: [],
  unaccountedIo: [],
};

describe('appReducer — transitions and guards', () => {
  it('starts on the conversation screen with an empty transcript', () => {
    expect(initialAppState.screen).toBe('conversation');
    expect(initialAppState.turns).toEqual([]);
    expect(initialAppState.busy).toBe(false);
  });

  it('appends user and assistant turns in order', () => {
    let s = appReducer(initialAppState, { type: 'user-said', content: 'hello' });
    s = appReducer(s, { type: 'assistant-said', content: 'hi there' });
    expect(s.turns).toEqual([
      { role: 'user', content: 'hello' },
      { role: 'assistant', content: 'hi there' },
    ]);
  });

  it('reviewed moves conversation -> review and stores the requirements', () => {
    const s = appReducer(initialAppState, { type: 'reviewed', requirements });
    expect(s.screen).toBe('review');
    expect(s.requirements).toBe(requirements);
  });

  it('GUARD: generated is ignored unless on the review screen', () => {
    const s = appReducer(initialAppState, { type: 'generated', result });
    expect(s.screen).toBe('conversation');
    expect(s.result).toBeUndefined();
  });

  it('generated moves review -> result and stores the result', () => {
    let s = appReducer(initialAppState, { type: 'reviewed', requirements });
    s = appReducer(s, { type: 'generated', result });
    expect(s.screen).toBe('result');
    expect(s.result).toBe(result);
  });

  it('back navigation: result -> review -> conversation, data retained', () => {
    let s = appReducer(initialAppState, { type: 'reviewed', requirements });
    s = appReducer(s, { type: 'generated', result });
    s = appReducer(s, { type: 'back-to-review' });
    expect(s.screen).toBe('review');
    expect(s.result).toBe(result); // retained — returning forward is cheap
    s = appReducer(s, { type: 'back-to-conversation' });
    expect(s.screen).toBe('conversation');
    expect(s.requirements).toBe(requirements);
  });

  it('GUARD: back-to-review is ignored without a result', () => {
    const s = appReducer(initialAppState, { type: 'back-to-review' });
    expect(s.screen).toBe('conversation');
  });

  it('failed records the error and clears busy; busy toggles', () => {
    let s: AppState = { ...initialAppState, busy: true };
    s = appReducer(s, { type: 'failed', message: 'no' });
    expect(s.error).toBe('no');
    expect(s.busy).toBe(false);
    s = appReducer(s, { type: 'busy', value: true });
    expect(s.busy).toBe(true);
    expect(s.error).toBeUndefined(); // starting new work clears the stale error
  });
});
