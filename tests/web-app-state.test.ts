// The web app-state reducer (Phase 1 UX Foundation; evolved by the local runtime bridge) — a PURE
// state machine for conversation → review → result. Transition GUARDS are the point: a screen is
// reachable only with its data present, and out-of-order actions are ignored rather than corrupting
// state.
//
// The bridge adds two properties this suite now locks: the store IS the browser-carried continuation
// state (projected by `continuationOf`, folded back from the runtime's returned state — no session id,
// no second transcript), and FAILURE IS NON-DESTRUCTIVE (a provider or server failure never erases the
// conversation or a prior artifact, and never advances a screen).

import { describe, it, expect } from 'vitest';
import { appReducer, continuationOf, initialAppState, type AppState } from '../src/web/app-state';
import { applyRequirementsDefaults } from '../src/shared/models';
import { initialContinuationState, type ContinuationState } from '../src/api/contract';
import { requirementsReviewModel, designPresentationModel } from '../src/presentation/presentation-model';

const requirements = applyRequirementsDefaults({ functions: ['button'] });
const review = requirementsReviewModel(requirements, { yourWords: ['hello'] });
const design = designPresentationModel({
  bom: { lines: [] },
  netlist: { components: [], nets: [] },
  claims: [],
  coverage: [],
  unaccountedIo: [],
});

const carried = (over: Partial<ContinuationState> = {}): ContinuationState => ({
  ...initialContinuationState(),
  ...over,
});

const reviewed = (state = carried()) =>
  appReducer(initialAppState, { type: 'reviewed', requirements, review, state });

describe('appReducer — transitions and guards', () => {
  it('starts on the conversation screen with an empty transcript and empty recovery context', () => {
    expect(initialAppState.screen).toBe('conversation');
    expect(initialAppState.turns).toEqual([]);
    expect(initialAppState.busy).toBe(false);
    expect(initialAppState.invalidTags).toEqual([]);
    expect(initialAppState.extractionFailed).toBe(false);
    expect(initialAppState.promptedBack).toBe(false);
  });

  it('appends the user turn locally, then adopts the runtime-returned transcript', () => {
    let s = appReducer(initialAppState, { type: 'user-said', content: 'hello' });
    expect(s.turns).toEqual([{ role: 'user', content: 'hello' }]);
    s = appReducer(s, {
      type: 'continued',
      state: carried({
        transcript: {
          turns: [
            { role: 'user', content: 'hello' },
            { role: 'assistant', content: 'hi there' },
          ],
        },
      }),
    });
    expect(s.turns).toEqual([
      { role: 'user', content: 'hello' },
      { role: 'assistant', content: 'hi there' },
    ]);
  });

  it('reviewed moves conversation -> review and stores requirements AND the review model', () => {
    const s = reviewed();
    expect(s.screen).toBe('review');
    expect(s.requirements).toBe(requirements);
    expect(s.review).toBe(review);
  });

  it('GUARD: generated is ignored unless on the review screen', () => {
    const s = appReducer(initialAppState, { type: 'generated', design });
    expect(s.screen).toBe('conversation');
    expect(s.design).toBeUndefined();
  });

  it('generated moves review -> result and stores the design model', () => {
    const s = appReducer(reviewed(), { type: 'generated', design });
    expect(s.screen).toBe('result');
    expect(s.design).toBe(design);
  });

  it('back navigation: result -> review -> conversation, data retained', () => {
    let s = appReducer(reviewed(), { type: 'generated', design });
    s = appReducer(s, { type: 'back-to-review' });
    expect(s.screen).toBe('review');
    expect(s.design).toBe(design); // retained — returning forward is cheap
    s = appReducer(s, { type: 'back-to-conversation' });
    expect(s.screen).toBe('conversation');
    expect(s.requirements).toBe(requirements);
  });

  it('GUARD: back-to-review is ignored without a design', () => {
    const s = appReducer(initialAppState, { type: 'back-to-review' });
    expect(s.screen).toBe('conversation');
  });

  it('failed records the coded error and clears busy; busy toggles', () => {
    let s: AppState = { ...initialAppState, busy: true };
    s = appReducer(s, { type: 'failed', error: { code: 'provider-unavailable', message: 'no' } });
    expect(s.error).toEqual({ code: 'provider-unavailable', message: 'no' });
    expect(s.busy).toBe(false);
    s = appReducer(s, { type: 'busy', value: true });
    expect(s.busy).toBe(true);
    expect(s.error).toBeUndefined(); // starting new work clears the stale error
  });
});

describe('interpretation gate', () => {
  it('"not my project" contradicts the interpretation and returns to conversation', () => {
    const s = appReducer(reviewed(), { type: 'not-my-project' });
    expect(s.screen).toBe('conversation');
    expect(s.interpretation).toBe('contradicted');
  });

  it('GUARD: generation is refused while the interpretation is contradicted', () => {
    let s = appReducer(reviewed(), { type: 'not-my-project' });
    s = { ...s, screen: 'review' };
    const after = appReducer(s, { type: 'generated', design });
    expect(after.screen).toBe('review');
    expect(after.design).toBeUndefined();
  });

  it('a FRESH extraction resolves the contradiction', () => {
    let s = appReducer(reviewed(), { type: 'not-my-project' });
    s = appReducer(s, { type: 'reviewed', requirements, review, state: carried() });
    expect(s.interpretation).toBe('unresolved');
  });

  it('a runtime response can never clear a contradiction the operator raised', () => {
    let s = appReducer(reviewed(), { type: 'not-my-project' });
    s = appReducer(s, { type: 'continued', state: carried({ interpretation: 'confirmed' }) });
    expect(s.interpretation).toBe('contradicted');
  });
});

describe('browser-carried state', () => {
  it('projects the store onto the wire shape — one transcript, no session id', () => {
    const s: AppState = {
      ...initialAppState,
      turns: [{ role: 'user', content: 'hi' }],
      invalidTags: ['reed-switch'],
      missing: 'the supply voltage',
      extractionFailed: true,
      promptedBack: true,
      interpretation: 'contradicted',
    };
    const projected = continuationOf(s);
    expect(projected).toEqual({
      transcript: { turns: [{ role: 'user', content: 'hi' }] },
      invalidTags: ['reed-switch'],
      missing: 'the supply voltage',
      extractionFailed: true,
      promptedBack: true,
      interpretation: 'contradicted',
      readyForReview: false,
    });
    expect(JSON.stringify(projected)).not.toMatch(/sessionId|session_id|cookie|token/i);
  });

  it('omits `missing` entirely when there is none — never an empty-string placeholder', () => {
    expect(continuationOf(initialAppState)).not.toHaveProperty('missing');
  });

  it('folds a runtime-returned recovery context back into the store', () => {
    const s = appReducer(initialAppState, {
      type: 'continued',
      state: carried({ invalidTags: ['reed-switch'], promptedBack: true }),
    });
    expect(s.invalidTags).toEqual(['reed-switch']);
    expect(s.promptedBack).toBe(true);
  });
});

describe('failure is non-destructive', () => {
  it('a failure preserves the transcript, the requirements and the review model', () => {
    const before = appReducer(reviewed(), { type: 'busy', value: true });
    const after = appReducer(
      { ...before, turns: [{ role: 'user', content: 'hello' }] },
      { type: 'failed', error: { code: 'provider-unavailable', message: 'down' } },
    );
    expect(after.turns).toEqual([{ role: 'user', content: 'hello' }]);
    expect(after.requirements).toBe(requirements);
    expect(after.review).toBe(review);
    expect(after.screen).toBe('review');
  });

  it('a recoverable failure folds the carried recovery values in without resetting the conversation', () => {
    const before = { ...initialAppState, turns: [{ role: 'user' as const, content: 'a reed switch' }] };
    const after = appReducer(before, {
      type: 'failed',
      error: { code: 'extraction-invalid', message: 'could not represent it' },
      state: carried({
        transcript: { turns: [{ role: 'user', content: 'a reed switch' }] },
        invalidTags: ['reed-switch'],
        extractionFailed: true,
      }),
    });
    expect(after.turns).toEqual([{ role: 'user', content: 'a reed switch' }]);
    expect(after.invalidTags).toEqual(['reed-switch']);
    expect(after.extractionFailed).toBe(true);
    expect(after.error?.code).toBe('extraction-invalid');
  });

  it('a failure NEVER advances the screen — there is no path from failed to review or result', () => {
    for (const code of ['extraction-invalid', 'recommendation-failed', 'server-unavailable'] as const) {
      const s = appReducer(initialAppState, { type: 'failed', error: { code, message: 'x' } });
      expect(s.screen).toBe('conversation');
      expect(s.requirements).toBeUndefined();
      expect(s.design).toBeUndefined();
    }
  });
});
