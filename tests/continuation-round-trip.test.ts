// CONTINUATION ROUND TRIP + server authority (#94 state-boundary defect), red-first.
//
// The defect: `continuationOf` projected an explicit field list and silently dropped
// `decisions` and `preflight`, so every browser turn discarded the PR #93 decision ledger and the
// #94 preflight fingerprints. Prior acceptance only passed because scripted judges re-supplied the
// ledger each turn. These tests fail against that projection and pass against the shared
// CARRIED_CONTINUATION_FIELDS list.

import { describe, it, expect } from 'vitest';
import {
  appReducer,
  continuationOf,
  initialAppState,
  CARRIED_CONTINUATION_FIELDS,
  type AppState,
} from '../src/web/app-state';
import { initialContinuationState, validateContinuationState, type ContinuationState } from '../src/api/contract';
import { routePreflight, MAX_PREFLIGHT_RUNS, PREFLIGHT_TRANSCRIPT_CEILING, type ApiDeps } from '../src/api/handlers';
import { assessPreflight } from '../src/application/preflight';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { applyRequirementsDefaults } from '../src/shared/models';
import type { DecisionRecord } from '../src/shared/models/conversation-decisions';

const provider = new FixtureComponentSearchProvider();

const DECISIONS: DecisionRecord[] = [
  { topic: 'display', kind: 'decision', detail: '16x2 LCD display' },
  { topic: 'display', kind: 'rejection', detail: 'OLED' },
  { topic: 'regulator', kind: 'constraint', detail: 'do not use a regulator' },
  { topic: 'exact board', kind: 'unresolved', detail: 'the person does not know' },
];
const PREFLIGHT = { askedFingerprints: ['bf_1234abcd'], runs: 2 };

const serverState = (): ContinuationState => ({
  ...initialContinuationState(),
  transcript: { turns: [{ role: 'user', content: 'hello' }, { role: 'assistant', content: 'hi' }] },
  invalidTags: ['reed-switch'],
  extractionFailed: true,
  promptedBack: true,
  readyForReview: true,
  missing: 'the supply voltage',
  decisions: DECISIONS,
  preflight: PREFLIGHT,
  mayOfferReview: false,
});

// ---- A. the round trip -------------------------------------------------------------------------------

describe('A. server response → applyContinuation → AppState → continuationOf → next request', () => {
  it('carries EVERY continuity field, decisions and preflight included', () => {
    const carried = serverState();
    const state: AppState = appReducer(initialAppState, { type: 'continued', state: carried });
    const next = continuationOf(state);

    expect(next.decisions).toEqual(DECISIONS);
    expect(next.preflight).toEqual(PREFLIGHT);
    // the SERVER-AUTHORITATIVE handoff decision round-trips too (operator manual review)
    expect(next.mayOfferReview).toBe(false);
    // everything else survives too
    expect(next.invalidTags).toEqual(['reed-switch']);
    expect(next.extractionFailed).toBe(true);
    expect(next.promptedBack).toBe(true);
    expect(next.readyForReview).toBe(true);
    expect(next.missing).toBe('the supply voltage');
    expect(next.transcript.turns).toEqual(carried.transcript.turns);
    // ...and the projection is contract-valid
    expect(validateContinuationState(JSON.parse(JSON.stringify(next))).ok).toBe(true);
  });

  it('is idempotent across repeated turns (no drift, no duplication)', () => {
    let state = appReducer(initialAppState, { type: 'continued', state: serverState() });
    const first = continuationOf(state);
    state = appReducer(state, { type: 'continued', state: first });
    expect(continuationOf(state)).toEqual(first);
  });

  it('deep-copies rather than aliasing the server payload', () => {
    const carried = serverState();
    const state = appReducer(initialAppState, { type: 'continued', state: carried });
    const projected = continuationOf(state);
    projected.decisions![0].detail = 'MUTATED';
    projected.preflight!.askedFingerprints.push('bf_other');
    expect(carried.decisions![0].detail).toBe('16x2 LCD display');
    expect(carried.preflight!.askedFingerprints).toEqual(['bf_1234abcd']);
  });
});

// ---- F. field-completeness lock ----------------------------------------------------------------------

describe('F. projection drift lock', () => {
  it('every carried field is actually projected by continuationOf', () => {
    const carried = serverState();
    const state = appReducer(initialAppState, { type: 'continued', state: carried });
    const next = continuationOf(state) as unknown as Record<string, unknown>;
    for (const field of CARRIED_CONTINUATION_FIELDS) {
      expect(next[field], `continuationOf dropped "${field}"`).toBeDefined();
    }
  });

  it('the carried list covers every optional ContinuationState field except the deliberate two', () => {
    // transcript is projected from `turns`; interpretation is the operator's own judgement and is
    // deliberately never taken from the wire (see applyContinuation).
    const contractFields = Object.keys(serverState()).filter(
      (k) => k !== 'transcript' && k !== 'interpretation',
    );
    expect([...CARRIED_CONTINUATION_FIELDS].sort()).toEqual(contractFields.sort());
  });
});

// ---- E. backward compatibility -----------------------------------------------------------------------

describe('E. legacy continuation without the new fields', () => {
  it('round-trips without throwing and never invents a pass', () => {
    const legacy = initialContinuationState(); // no decisions, no preflight
    const state = appReducer(initialAppState, { type: 'continued', state: legacy });
    const next = continuationOf(state);
    expect(next.decisions).toBeUndefined();
    expect(next.preflight).toBeUndefined();
    expect(next.readyForReview).toBe(false);
    expect(validateContinuationState(JSON.parse(JSON.stringify(next))).ok).toBe(true);
  });
});

// ---- D. tampered continuation ------------------------------------------------------------------------

describe('D. the browser may make the server more conservative, never less', () => {
  const preflightDeps = (result: Awaited<ReturnType<typeof assessPreflight>>): ApiDeps => ({
    model: 'stub',
    keyConfigured: true,
    session: {
      nextTurn: () => Promise.resolve('reply'),
      judge: () => Promise.resolve({ done: true, sufficient: true }),
      extract: () => Promise.reject(new Error('unused')),
      recommend: () => Promise.reject(new Error('unused')),
      eligibility: () => Promise.reject(new Error('unused')),
      preflight: () => Promise.resolve(result),
    },
  });

  const blockedReq = applyRequirementsDefaults({
    projectType: 'other',
    mcu: { family: 'esp32' },
    supply: {
      railVolts: 0,
      source: 'battery',
      sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.2 },
      directInput: { inputPath: 'VDD', converterRefused: true },
    },
    io: { digitalIn: 1, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 },
    functions: ['button'],
    constraints: [{ kind: 'battery-powered', value: true }],
  });

  it('a claimed "ready"/"eligible" continuation cannot make preflight pass — it is recomputed', async () => {
    const real = await assessPreflight(blockedReq, provider);
    expect(real.status).toBe('conversation-action-required');
    // the client claims everything is fine; the server ignores the claim and routes the real blocker
    const out = await routePreflight(preflightDeps(real), { turns: [] }, [], {
      askedFingerprints: [],
      runs: 0,
    });
    expect(out.blocker?.code).toBe('board-identity-unknown');
  });

  it('a reset/negative/NaN run counter cannot buy extra runs', async () => {
    const real = await assessPreflight(blockedReq, provider);
    for (const runs of [-5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const out = await routePreflight(preflightDeps(real), { turns: [] }, [], {
        askedFingerprints: [],
        runs: runs as number,
      });
      expect(Number.isFinite(out.preflight.runs)).toBe(true);
      expect(out.preflight.runs).toBeGreaterThanOrEqual(0);
    }
  });

  it('the SERVER-side transcript ceiling bounds preflight even when the client resets its counter', async () => {
    const real = await assessPreflight(blockedReq, provider);
    const longTranscript = {
      turns: Array.from({ length: PREFLIGHT_TRANSCRIPT_CEILING + 1 }, (_, i) => ({
        role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
        content: `turn ${i}`,
      })),
    };
    // the client pretends this is a fresh interview; the transcript says otherwise
    const out = await routePreflight(preflightDeps(real), longTranscript, [], {
      askedFingerprints: [],
      runs: 0,
    });
    expect(out.blocker).toBeUndefined();
  });

  it('the cap itself is server-enforced', async () => {
    const real = await assessPreflight(blockedReq, provider);
    const out = await routePreflight(preflightDeps(real), { turns: [] }, [], {
      askedFingerprints: [],
      runs: MAX_PREFLIGHT_RUNS,
    });
    expect(out.blocker).toBeUndefined();
  });
});
