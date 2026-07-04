// #42 Part 2a — the io-consumption audit, coverage-side only. The backstop for requirements captured
// ONLY as io counts (the #42 blind spot: three pots became io.analogIn:3 and vanished — io-only
// requirements bypass both tag-keyed omission walks). Two layers here:
//   1. auditUnaccountedIo — the PURE audit in shared/models (the single implementation Part 2b's future
//      oracle rule will import, making walk-parity structural — the #35 lesson).
//   2. End-to-end through TrivialRecommender: the audit surfaces via RecommendationResult.unaccountedIo.
// All deterministic, fixtures-only, no LLM. The declared counts are extraction-DECLARED, never asserted
// as truth (#24) — the wording tests lock that framing.

import { describe, it, expect } from 'vitest';
import {
  auditUnaccountedIo,
  applyRequirementsDefaults,
  DEFAULT_IO,
  type IoCounts,
} from '../src/shared/models';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';

const io = (overrides: Partial<IoCounts>): IoCounts => ({ ...DEFAULT_IO, ...overrides });

describe('auditUnaccountedIo — the pure audit (#42 Part 2a)', () => {
  it('flags a declared field with zero consumption (the backstop core), declared-not-asserted wording', () => {
    expect(auditUnaccountedIo(io({ analogIn: 3 }), [], [])).toEqual([
      {
        field: 'analogIn',
        declared: 3,
        request: '3 analog inputs (from the conversation)',
        reason:
          'no part in this list uses an analog input — if you asked for knobs, sliders, or plain-voltage sensors, they are missing here; if you did not, this may be over-counted',
      },
    ]);
  });

  it('singular request wording at declared 1', () => {
    const out = auditUnaccountedIo(io({ analogIn: 1 }), [], []);
    expect(out[0]?.request).toBe('1 analog input (from the conversation)');
  });

  it('ANY consumption accounts — zero-vs-nonzero, incl. over-provisioned quantity (unit-only shape)', () => {
    // declared 2 with 3 buttons: the recommender path cannot produce quantity≠count for these fields
    // (requestedCount reads the count itself), so the over-provisioned shape is exercised here directly.
    expect(auditUnaccountedIo(io({ digitalIn: 2 }), [{ category: 'pushbutton', quantity: 3 }], [])).toEqual([]);
  });

  it('quantity multiplies per-unit consumption (rotary-encoder: digitalIn 2 per unit)', () => {
    expect(auditUnaccountedIo(io({ digitalIn: 4 }), [{ category: 'rotary-encoder', quantity: 2 }], [])).toEqual([]);
  });

  it('explicit-empty speaker consumes nothing (a chained part — the amp is the MCU-facing consumer)', () => {
    const out = auditUnaccountedIo(io({ pwmOut: 1 }), [{ category: 'speaker', quantity: 5 }], []);
    expect(out.map((l) => l.field)).toEqual(['pwmOut']);
  });

  it('provider/support categories are table-absent and never consume (mcu, resistor)', () => {
    const out = auditUnaccountedIo(
      io({ digitalOut: 1 }),
      [
        { category: 'mcu', quantity: 1 },
        { category: 'resistor', quantity: 4 },
      ],
      [],
    );
    expect(out.map((l) => l.field)).toEqual(['digitalOut']);
  });

  it('i2c is never audited (exempt: its own rule pullup-present; #17 presence-not-count)', () => {
    expect(auditUnaccountedIo(io({ i2c: 2 }), [], [])).toEqual([]);
  });

  it('uart is never audited (MCU-intrinsic: the dev-board USB bridge)', () => {
    expect(auditUnaccountedIo(io({ uart: 3 }), [], [])).toEqual([]);
  });

  it('folds a field explained by an unfulfilled MAPPED tag (the pots dedup: no double-report)', () => {
    expect(auditUnaccountedIo(io({ analogIn: 3 }), [], ['potentiometer'])).toEqual([]);
  });

  it('an unfulfilled UNMAPPED tag cannot fold — the documented doubled residual (motor-servo + pwmOut)', () => {
    // motor-servo has no FUNCTION_ALLOWED_CATEGORIES entry → no composition path → pwmOut still flags.
    // Honest-doubled beats silent; self-heals when the tag gets a Part-1-style mapping + consumption entry.
    const out = auditUnaccountedIo(io({ pwmOut: 4 }), [], ['motor-servo']);
    expect(out.map((l) => l.field)).toEqual(['pwmOut']);
  });

  it('output follows AUDITED_IO_FIELDS order (deterministic)', () => {
    const out = auditUnaccountedIo(io({ spi: 1, analogIn: 2, digitalIn: 1 }), [], []);
    expect(out.map((l) => l.field)).toEqual(['digitalIn', 'analogIn', 'spi']);
  });
});

describe('TrivialRecommender — the audit surfaces through recommend() (#42 Part 2a)', () => {
  const recommender = new TrivialRecommender();
  const provider = new FixtureComponentSearchProvider();

  it('the pots case: the potentiometer coverage line appears and FOLDS analogIn (no double-report)', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'robotics',
      mcu: { family: 'esp32' },
      functions: ['potentiometer'],
      io: { ...DEFAULT_IO, analogIn: 3 },
    });
    const result = await recommender.recommend(req, provider);
    expect(result.coverage).toContainEqual({
      request: 'potentiometer (function)',
      reason: 'no part available in its category',
    });
    expect(result.unaccountedIo).toEqual([]);
  });

  it('the #42 bypass: analogIn:3 with NO tag surfaces the audit line (catches what tagging misses)', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'robotics',
      mcu: { family: 'esp32' },
      functions: [],
      io: { ...DEFAULT_IO, analogIn: 3 },
    });
    const result = await recommender.recommend(req, provider);
    expect(result.unaccountedIo.map((l) => ({ field: l.field, request: l.request }))).toEqual([
      { field: 'analogIn', request: '3 analog inputs (from the conversation)' },
    ]);
  });

  it('a selected consumer clears its field (button ↔ digitalIn, led ↔ digitalOut)', async () => {
    const req = applyRequirementsDefaults({
      mcu: { family: 'esp32' },
      functions: ['button', 'display-led'],
      io: { ...DEFAULT_IO, digitalIn: 2, digitalOut: 1 },
    });
    const result = await recommender.recommend(req, provider);
    expect(result.unaccountedIo).toEqual([]);
  });

  it('declared-with-nothing flags per audited field; i2c and uart never flag', async () => {
    const req = applyRequirementsDefaults({
      mcu: { family: 'esp32' },
      functions: [],
      io: { ...DEFAULT_IO, digitalIn: 1, digitalOut: 2, pwmOut: 1, spi: 1, i2c: 1, uart: 1 },
    });
    const result = await recommender.recommend(req, provider);
    expect(result.unaccountedIo.map((l) => l.field)).toEqual(['digitalIn', 'digitalOut', 'pwmOut', 'spi']);
  });
});
