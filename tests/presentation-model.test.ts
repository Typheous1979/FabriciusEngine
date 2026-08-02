// The canonical presentation model (Phase 1 UX Foundation) — ONE React-free, theme-free derivation
// layer consumed by BOTH renderArtifactText and the web screens. These tests pin the derivations that
// previously lived duplicated in render-text.ts and artifact-view.tsx (multi-unit wired-count, the
// unrepresentable-vs-coverage dedup, status wording, withheld-power mapping) plus the review model's
// honest unresolved-information derivation. Wording is sourced from honesty.ts, never re-typed.

import { describe, it, expect } from 'vitest';
import {
  requirementsReviewModel,
  designPresentationModel,
} from '../src/presentation/presentation-model';
import {
  CLAIM_STATUS_WORD,
  COVERAGE_HEADING,
  POWER_WITHHELD_HEADING,
  CLAIMS_HEADING,
  CLAIMS_DISCLAIMER,
  UNVERIFIED_SUGGESTION,
  MULTI_UNIT_NOTE,
  NOT_CHECKED_HEADING,
  NOT_CHECKED_NOTE,
} from '../src/presentation/honesty';
import { applyRequirementsDefaults, DEFAULT_IO } from '../src/shared/models';
import type { RecommendationResult } from '../src/modules/recommend/recommender';

describe('requirementsReviewModel — the review-screen contract', () => {
  it('carries purpose, controller, supply+rails, functions with attributed counts, readable constraints', () => {
    const req = applyRequirementsDefaults({
      projectType: 'sensor-logger',
      mcu: { family: 'atmega328-arduino', part: 'ARDUINO-UNO-R3' },
      supply: { railVolts: 5, source: 'usb', rails: [{ volts: 3.3, name: 'logic' }] },
      io: { ...DEFAULT_IO, digitalIn: 1, uart: 1 },
      functions: ['gps', 'button'],
      functionCounts: { gps: 1, button: 2 },
      constraints: [
        { kind: 'budget', maxUsd: 40 },
        { kind: 'battery-powered', value: true },
        { kind: 'max-current-ma', value: 500 },
        { kind: 'through-hole-only', value: true },
        { kind: 'form-factor', value: 'handlebar mount' },
      ],
      notes: 'Rider asked for a NEO-6M by name.',
    });
    const m = requirementsReviewModel(req, ['L298N motor driver']);
    expect(m.purpose).toBe('sensor-logger');
    expect(m.controller).toEqual({ family: 'atmega328-arduino', requestedPart: 'ARDUINO-UNO-R3' });
    expect(m.supply.railVolts).toBe(5);
    expect(m.supply.source).toBe('usb');
    expect(m.supply.rails).toEqual([{ volts: 3.3, name: 'logic' }]);
    expect(m.functions).toEqual([
      { tag: 'gps', count: 1 },
      { tag: 'button', count: 2 },
    ]);
    expect(m.constraints).toHaveLength(5);
    expect(m.constraints.join('\n')).toContain('$40');
    expect(m.constraints.join('\n')).toContain('battery');
    expect(m.constraints.join('\n')).toContain('500');
    expect(m.constraints.join('\n')).toContain('through-hole');
    expect(m.constraints.join('\n')).toContain('handlebar mount');
    // original user wording ONLY where the schema/session actually carries it: notes + session values
    expect(m.userWording.notes).toBe('Rider asked for a NEO-6M by name.');
    expect(m.userWording.unrepresentable).toEqual(['L298N motor driver']);
  });

  it('functions without an attributed count carry count undefined (legacy io-derived quantity)', () => {
    const req = applyRequirementsDefaults({ functions: ['button'] });
    expect(requirementsReviewModel(req).functions).toEqual([{ tag: 'button', count: undefined }]);
  });

  it('derives unresolved information honestly: rail 0, source unspecified, family other with no part', () => {
    const req = applyRequirementsDefaults({
      mcu: { family: 'other' },
      supply: { railVolts: 0, source: 'unspecified' },
    });
    const m = requirementsReviewModel(req);
    const joined = m.unresolved.join('\n');
    expect(m.unresolved.length).toBe(3);
    expect(joined).toContain('rail voltage');
    expect(joined).toContain('power source');
    expect(joined).toContain('microcontroller');
  });

  it('a fully-pinned supply/controller yields no unresolved entries', () => {
    const req = applyRequirementsDefaults({
      mcu: { family: 'rp2040' },
      supply: { railVolts: 3.3, source: 'usb' },
    });
    expect(requirementsReviewModel(req).unresolved).toEqual([]);
  });
});

const baseResult: RecommendationResult = {
  bom: {
    lines: [
      { mpn: 'ARDUINO-UNO-R3', provider: 'fixture', quantity: 1, role: 'microcontroller' },
      { mpn: 'TS-1187A-B', provider: 'fixture', quantity: 3, role: 'pushbutton' },
    ],
  },
  netlist: {
    components: [
      { ref: 'U1', kind: 'mcu', mpn: 'ARDUINO-UNO-R3', provider: 'fixture', pins: [] },
      { ref: 'SW1', kind: 'button', mpn: 'TS-1187A-B', provider: 'fixture', pins: [] },
    ],
    nets: [
      { name: 'SW1_SIGNAL', connections: [{ component: 'U1', pin: 'GPIO1' }, { component: 'SW1', pin: '1' }] },
      { name: 'EMPTY_NET', connections: [] },
    ],
  },
  claims: [
    { verifierId: 'netlist-graph', tier: 'structural', status: 'satisfied', scope: 'graph ok' },
    { verifierId: 'constraint-supply-rail', tier: 'structural', status: 'violated', scope: 'NEO-6M: 3.3V vs rail(s) 5V' },
    { verifierId: 'constraint-budget', tier: 'structural', status: 'unknown', scope: 'no price field' },
  ],
  coverage: [{ request: 'speaker (function)', reason: 'no matching part category in the catalog' }],
  unaccountedIo: [],
  unrepresentable: ['speaker', 'USB power bank'],
  designNotes: 'the notes',
  withheldPower: [
    {
      source: '5V rail (declared)',
      sourceVoltage: [5],
      destComponent: 'U2',
      destPin: 'VCC',
      destAcceptedVoltage: 3.3,
      status: 'violated',
      reason: 'NEO-6M accepts 3.3V but the rail is 5V — a compatible rail or a conversion path is required',
      resolutionKind: 'compatible-rail-required',
    },
  ],
};

describe('designPresentationModel — the single derivation source for text AND web', () => {
  it('maps parts, joins connection pins, and marks the empty net', () => {
    const m = designPresentationModel(baseResult);
    expect(m.parts).toEqual(baseResult.bom.lines);
    expect(m.connections).toEqual([
      { name: 'SW1_SIGNAL', pins: 'U1.GPIO1 — SW1.1' },
      { name: 'EMPTY_NET', pins: '(no pins)' },
    ]);
  });

  it('multi-unit note appears exactly when a BOM quantity exceeds the wired count of that MPN', () => {
    expect(designPresentationModel(baseResult).multiUnitNote).toBe(MULTI_UNIT_NOTE); // 3 asked, 1 wired
    const singles: RecommendationResult = {
      ...baseResult,
      bom: { lines: [{ mpn: 'TS-1187A-B', provider: 'fixture', quantity: 1, role: 'pushbutton' }] },
    };
    expect(designPresentationModel(singles).multiUnitNote).toBeUndefined();
  });

  it('dedups unrepresentable values already surfaced as coverage lines (the #56 rule)', () => {
    const m = designPresentationModel(baseResult);
    expect(m.unrepresentable).toEqual(['USB power bank']); // 'speaker' is covered by 'speaker (function)'
    expect(m.designNotes).toBe('the notes');
  });

  it('maps withheld power to endpoint + reason + status, and checks to tier/status/scope with the honesty word', () => {
    const m = designPresentationModel(baseResult);
    expect(m.withheldPower).toEqual([
      {
        endpoint: 'U2.VCC',
        reason: 'NEO-6M accepts 3.3V but the rail is 5V — a compatible rail or a conversion path is required',
        status: 'violated',
      },
    ]);
    expect(m.checks[1]).toEqual({
      id: 'constraint-supply-rail',
      tierLabel: 'Structural',
      status: 'violated',
      statusWord: CLAIM_STATUS_WORD.violated,
      scope: 'NEO-6M: 3.3V vs rail(s) 5V',
    });
  });

  it('carries the honesty headings, disclaimers, and the not-checked ceiling — sourced, never re-typed', () => {
    const m = designPresentationModel(baseResult);
    expect(m.headings.omitted).toBe(COVERAGE_HEADING);
    expect(m.headings.withheldPower).toBe(POWER_WITHHELD_HEADING);
    expect(m.headings.checks).toBe(CLAIMS_HEADING);
    expect(m.headings.notChecked).toBe(NOT_CHECKED_HEADING);
    expect(m.disclaimers.unverified).toBe(UNVERIFIED_SUGGESTION);
    expect(m.disclaimers.checks).toBe(CLAIMS_DISCLAIMER);
    expect(m.notChecked).toBe(NOT_CHECKED_NOTE);
  });

  it('absent optional fields normalize to empty (withheldPower omitted, no unrepresentable)', () => {
    const bare: RecommendationResult = {
      bom: { lines: [] },
      netlist: { components: [], nets: [] },
      claims: [],
      coverage: [],
      unaccountedIo: [],
    };
    const m = designPresentationModel(bare);
    expect(m.withheldPower).toEqual([]);
    expect(m.unrepresentable).toEqual([]);
    expect(m.parts).toEqual([]);
    expect(m.multiUnitNote).toBeUndefined();
  });
});
