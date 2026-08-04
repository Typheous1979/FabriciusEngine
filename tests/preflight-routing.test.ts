// CONVERSATIONAL PREFLIGHT routing + loop governance (#94 slice 1), red-first.
//
// The preflight consults the SAME deterministic gate Requirements Review runs, and routes by
// blocker OWNERSHIP: the person can still act (ask once), the design itself conflicts (explain,
// don't offer review), or only the catalog is short (open review, state the limitation). It
// designs nothing, authorizes nothing, and its "ready" is never cached as permission to generate.

import { describe, it, expect, vi } from 'vitest';
import {
  assessPreflight,
  blockerFingerprint,
  leadBlocker,
  PREFLIGHT_STATUSES,
} from '../src/application/preflight';
import { routePreflight, preflightInstruction, handleTurn, handleGenerate, MAX_PREFLIGHT_RUNS, type ApiDeps } from '../src/api/handlers';
import { assessGenerationEligibility } from '../src/application/generation-eligibility';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { initialContinuationState, type ContinuationState } from '../src/api/contract';
import { READY_FOR_REVIEW_MESSAGE } from '../src/modules/conversation/completion-judgment';
import { applyRequirementsDefaults, type Requirements } from '../src/shared/models';
import type { DecisionRecord } from '../src/shared/models/conversation-decisions';
import type { PreflightResult } from '../src/application/preflight';

const provider = new FixtureComponentSearchProvider();

const rec = (topic: string, kind: DecisionRecord['kind'], detail: string): DecisionRecord => ({
  topic,
  kind,
  detail,
});

/** A: family-only ESP32 wired straight to VDD — identity is the person's to supply. */
const FAMILY_ONLY_DIRECT = (): Requirements =>
  applyRequirementsDefaults({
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

/** B: the EXACT board, proven outside its modeled window. */
const EXACT_INCOMPATIBLE = (): Requirements =>
  applyRequirementsDefaults({ ...FAMILY_ONLY_DIRECT(), mcu: { family: 'esp32', part: 'ESP32-WROOM-32' } });

/** C: the corrected conversation — the person changes their own constraint to a proven path. */
const CORRECTED = (): Requirements =>
  applyRequirementsDefaults({
    projectType: 'other',
    mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
    supply: {
      railVolts: 3.3,
      source: 'battery',
      sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.2 },
      sourceHardware: [{ role: 'battery-holder', part: 'Keystone Electronics 2478' }],
      transitions: [{ toVolts: 3.3, via: 'part', part: 'Traco Power TSR 1-2433' }],
    },
    io: { digitalIn: 1, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 },
    functions: ['button'],
    constraints: [{ kind: 'battery-powered', value: true }],
  });

/** D: the exact Arduino whose requested input path the catalog does not model. */
const CATALOG_GAP = (): Requirements =>
  applyRequirementsDefaults({
    ...FAMILY_ONLY_DIRECT(),
    mcu: { family: 'atmega328-arduino', part: 'ARDUINO-UNO-R3' },
  });

// ---- A/B/D/E: routing by ownership ------------------------------------------------------------------

describe('assessPreflight — one projection of the shared deterministic gate', () => {
  it('A. missing exact identity routes to the CONVERSATION and withholds review', async () => {
    const r = await assessPreflight(FAMILY_ONLY_DIRECT(), provider);
    expect(r.status).toBe('conversation-action-required');
    expect(r.mayOfferReview).toBe(false);
    expect(r.generationEligible).toBe(false);
    const lead = leadBlocker(r);
    expect(lead?.code).toBe('board-identity-unknown');
    expect(lead?.ownership).toBe('conversation-resolvable');
    expect(lead?.remediationCategory).toBe('supply-missing-fact');
    // never infers the module
    expect(JSON.stringify(r.blockers.map((b) => b.explanation))).not.toContain('ESP32-WROOM-32');
  });

  it('A. once the topic is exhausted, review opens WITH the blocker still visible', async () => {
    const answered = [rec('exact board', 'unresolved', 'the person does not know')];
    const r = await assessPreflight(FAMILY_ONLY_DIRECT(), provider, answered);
    expect(r.status).toBe('review-with-catalog-blockers');
    expect(r.mayOfferReview).toBe(true);
    // ...and generation stays disabled
    expect(r.generationEligible).toBe(false);
    expect(r.blockers.find((b) => b.code === 'board-identity-unknown')?.exhausted).toBe(true);
  });

  it('B. a proven design conflict routes to design-incompatible and withholds review', async () => {
    const r = await assessPreflight(EXACT_INCOMPATIBLE(), provider);
    expect(r.status).toBe('design-incompatible');
    expect(r.mayOfferReview).toBe(false);
    const lead = leadBlocker(r);
    expect(lead?.ownership).toBe('design-incompatible');
    expect(lead?.remediationCategory).toBe('change-design-constraint');
    expect(lead?.explanation).toContain('ESP32-WROOM-32 VDD accepts at most 3.6V');
  });

  it('D. a catalog gap permits review and never routes to the conversation', async () => {
    const r = await assessPreflight(CATALOG_GAP(), provider);
    expect(r.status).toBe('review-with-catalog-blockers');
    expect(r.mayOfferReview).toBe(true);
    expect(r.generationEligible).toBe(false);
    expect(r.blockers.every((b) => b.ownership !== 'conversation-resolvable')).toBe(true);
    expect(r.blockers[0].remediationCategory).toBe('await-catalog-evidence');
  });

  it('E. the proven Keystone + Traco path is ready', async () => {
    const r = await assessPreflight(CORRECTED(), provider);
    expect(r.status).toBe('ready');
    expect(r.mayOfferReview).toBe(true);
    expect(r.generationEligible).toBe(true);
    expect(r.blockers).toEqual([]);
  });

  it('never upgrades the shared gate: eligibility and preflight agree on every fixture', async () => {
    for (const req of [FAMILY_ONLY_DIRECT(), EXACT_INCOMPATIBLE(), CATALOG_GAP(), CORRECTED()]) {
      const [pre, gate] = await Promise.all([
        assessPreflight(req, provider),
        assessGenerationEligibility(req, provider),
      ]);
      expect(pre.generationEligible).toBe(gate.eligible);
      expect(pre.blockers.map((b) => b.code)).toEqual(gate.blockers.map((b) => b.code));
    }
  });

  it('fingerprints are stable, identity-derived, and collision-free across conditions', () => {
    const a = blockerFingerprint({ code: 'board-identity-unknown', ownership: 'conversation-resolvable', subject: 'VDD direct input' });
    expect(a).toBe(blockerFingerprint({ code: 'board-identity-unknown', ownership: 'conversation-resolvable', subject: 'VDD direct input' }));
    expect(a).not.toBe(blockerFingerprint({ code: 'board-identity-unknown', ownership: 'conversation-resolvable', subject: 'VIN direct input' }));
    expect(PREFLIGHT_STATUSES).toContain('review-with-catalog-blockers');
  });
});

// ---- F: loop governance ------------------------------------------------------------------------------

describe('loop governance — an unchanged blocker never asks twice', () => {
  const stubDeps = (result: PreflightResult | undefined, spy = vi.fn()): ApiDeps => ({
    model: 'stub',
    keyConfigured: true,
    session: {
      nextTurn: () => Promise.resolve('reply'),
      judge: () => Promise.resolve({ done: true, sufficient: true }),
      extract: () => Promise.reject(new Error('unused')),
      recommend: () => Promise.reject(new Error('unused')),
      eligibility: () => Promise.reject(new Error('unused')),
      preflight: async (...args: unknown[]) => {
        spy(...args);
        return result;
      },
    },
  });

  const blocked = async (): Promise<PreflightResult> => assessPreflight(FAMILY_ONLY_DIRECT(), provider);

  it('raises the blocker ONCE, then lets the handoff proceed', async () => {
    const deps = stubDeps(await blocked());
    const first = await routePreflight(deps, { turns: [] }, [], { askedFingerprints: [], runs: 0 });
    expect(first.blocker?.code).toBe('board-identity-unknown');
    expect(first.preflight.askedFingerprints).toHaveLength(1);

    const second = await routePreflight(deps, { turns: [] }, [], first.preflight);
    expect(second.blocker).toBeUndefined(); // same fingerprint — never re-asked
    expect(second.preflight.runs).toBe(2);
  });

  it('is bounded: preflight stops being invoked past the cap', async () => {
    const spy = vi.fn();
    const deps = stubDeps(await blocked(), spy);
    const capped = await routePreflight(deps, { turns: [] }, [], {
      askedFingerprints: [],
      runs: MAX_PREFLIGHT_RUNS,
    });
    expect(capped.blocker).toBeUndefined();
    expect(spy).not.toHaveBeenCalled();
  });

  it('a preflight failure never blocks the handoff and never fakes a pass', async () => {
    const deps: ApiDeps = {
      model: 'stub',
      keyConfigured: true,
      session: {
        nextTurn: () => Promise.resolve('reply'),
        judge: () => Promise.resolve({ done: true, sufficient: true }),
        extract: () => Promise.reject(new Error('unused')),
        recommend: () => Promise.reject(new Error('unused')),
        eligibility: () => Promise.reject(new Error('unused')),
        preflight: () => Promise.reject(new Error('boom')),
      },
    };
    const out = await routePreflight(deps, { turns: [] }, [], { askedFingerprints: [], runs: 0 });
    expect(out.blocker).toBeUndefined();
    expect(out.preflight.runs).toBe(1);
  });

  it('a MATERIALLY different blocker still routes (new fingerprint)', async () => {
    const deps = stubDeps(await assessPreflight(EXACT_INCOMPATIBLE(), provider));
    const prior = blockerFingerprint({
      code: 'board-identity-unknown',
      ownership: 'conversation-resolvable',
      subject: 'VDD direct input',
    });
    const out = await routePreflight(deps, { turns: [] }, [], { askedFingerprints: [prior], runs: 1 });
    expect(out.blocker?.ownership).toBe('design-incompatible');
  });
});

// ---- routing wording -------------------------------------------------------------------------------

describe('preflightInstruction — deterministic framing by ownership', () => {
  it('a design conflict asks which of THEIR choices changes, inserting nothing', async () => {
    const lead = leadBlocker(await assessPreflight(EXACT_INCOMPATIBLE(), provider));
    const note = preflightInstruction(lead!);
    expect(note).toMatch(/deterministic conflict/i);
    expect(note).toMatch(/which of THEIR OWN choices/i);
    expect(note).toMatch(/Never insert a regulator, board, rail, converter, or source/i);
    expect(note).toMatch(/never describe any alternative as safe, suitable, or guaranteed/i);
    expect(note).toMatch(/do not tell them the design is ready for review/i);
  });

  it('a conversation-resolvable blocker is passed through verbatim (no invented framing)', async () => {
    const lead = leadBlocker(await assessPreflight(FAMILY_ONLY_DIRECT(), provider));
    expect(preflightInstruction(lead!)).toBe(lead!.explanation);
  });
});

// ---- handleTurn integration + I: review authority ---------------------------------------------------

describe('handleTurn — preflight holds the handoff, then releases it', () => {
  function deps(preflight: PreflightResult | undefined, reply: string): ApiDeps {
    return {
      model: 'stub',
      keyConfigured: true,
      session: {
        nextTurn: () => Promise.resolve(reply),
        judge: () => Promise.resolve({ done: true, sufficient: true }),
        extract: () => Promise.reject(new Error('unused')),
        recommend: () => Promise.reject(new Error('unused')),
        eligibility: () => Promise.reject(new Error('unused')),
        preflight: () => Promise.resolve(preflight),
      },
    };
  }
  const state = (over: Partial<ContinuationState> = {}): { state: ContinuationState } => ({
    state: {
      ...initialContinuationState(),
      transcript: { turns: [{ role: 'user', content: 'that is everything' }] },
      ...over,
    },
  });

  it('A. a conversation blocker keeps the interview going instead of handing off', async () => {
    const result = await handleTurn(
      deps(await assessPreflight(FAMILY_ONLY_DIRECT(), provider), 'Which exact ESP32 board are you using?'),
      state(),
    );
    const body = result.body as { reply: string; state: ContinuationState };
    expect(body.reply).not.toBe(READY_FOR_REVIEW_MESSAGE);
    expect(body.state.readyForReview).toBe(false);
    expect(body.state.preflight?.askedFingerprints).toHaveLength(1);
  });

  it('A. the SAME blocker on the next attempt releases the handoff (asked once)', async () => {
    const pre = await assessPreflight(FAMILY_ONLY_DIRECT(), provider);
    const asked = leadBlocker(pre)!.fingerprint;
    const result = await handleTurn(
      deps(pre, 'unused'),
      state({ preflight: { askedFingerprints: [asked], runs: 1 } }),
    );
    const body = result.body as { reply: string; state: ContinuationState };
    expect(body.reply).toBe(READY_FOR_REVIEW_MESSAGE);
    expect(body.state.readyForReview).toBe(true);
  });

  it('D. a catalog-only preflight hands off immediately (no interrogation)', async () => {
    const result = await handleTurn(deps(await assessPreflight(CATALOG_GAP(), provider), 'unused'), state());
    const body = result.body as { reply: string; state: ContinuationState };
    expect(body.reply).toBe(READY_FOR_REVIEW_MESSAGE);
    expect(body.state.preflight?.askedFingerprints).toEqual([]);
  });

  it('E. a ready preflight hands off normally', async () => {
    const result = await handleTurn(deps(await assessPreflight(CORRECTED(), provider), 'unused'), state());
    expect((result.body as { reply: string }).reply).toBe(READY_FOR_REVIEW_MESSAGE);
  });

  it('legacy deps without a preflight seam behave exactly as before', async () => {
    const legacy: ApiDeps = {
      model: 'stub',
      keyConfigured: true,
      session: {
        nextTurn: () => Promise.resolve('unused'),
        judge: () => Promise.resolve({ done: true, sufficient: true }),
        extract: () => Promise.reject(new Error('unused')),
        recommend: () => Promise.reject(new Error('unused')),
        eligibility: () => Promise.reject(new Error('unused')),
      },
    };
    expect((await handleTurn(legacy, state())).status).toBe(200);
    expect(((await handleTurn(legacy, state())).body as { reply: string }).reply).toBe(READY_FOR_REVIEW_MESSAGE);
  });
});

describe('I. Requirements Review remains authoritative', () => {
  it('a preflight PASS never authorizes generation — the gate recomputes and refuses', async () => {
    // preflight says ready for a DIFFERENT (proven) design; the submitted requirements are not
    const pass = await assessPreflight(CORRECTED(), provider);
    expect(pass.status).toBe('ready');

    const deps: ApiDeps = {
      model: 'stub',
      keyConfigured: true,
      session: {
        nextTurn: () => Promise.resolve('unused'),
        judge: () => Promise.resolve({ done: true, sufficient: true }),
        extract: () => Promise.reject(new Error('unused')),
        recommend: () => Promise.reject(new Error('recommender must never run')),
        eligibility: (r) => assessGenerationEligibility(r, provider),
        preflight: () => Promise.resolve(pass),
      },
    };
    const result = await handleGenerate(deps, { requirements: EXACT_INCOMPATIBLE() });
    expect(result.status).toBe(409);
    expect((result.body as { error: { code: string } }).error.code).toBe('generation-blocked');
  });
});
