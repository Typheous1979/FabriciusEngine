// The canonical presentation model (Phase 1 UX Foundation + UX repair) — ONE React-free, theme-free
// derivation layer consumed by BOTH renderArtifactText and the web screens. These tests pin the
// derivations that previously lived duplicated in render-text.ts and artifact-view.tsx (multi-unit
// wired-count, the unrepresentable-vs-coverage dedup, status wording, withheld-power mapping) plus
// the review model's honest unresolved-information derivation, the truthful wording PROVENANCE split
// (yourWords = verbatim only; designNotes = synthesized), and the novice-first labels with the raw
// enum kept as secondary technical detail. Wording is sourced from honesty.ts, never re-typed.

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
  it('carries novice-first purpose/controller/supply with the enum as secondary technical detail', () => {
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
      notes: 'Synthesized notes about a NEO-6M.',
    });
    const m = requirementsReviewModel(req, { yourWords: ['I want a tracker'] });
    expect(m.purpose.technical).toBe('sensor-logger');
    expect(m.purpose.label).not.toBe('sensor-logger'); // novice-readable, not the raw enum
    expect(m.controller.technical).toBe('atmega328-arduino');
    expect(m.controller.label).toMatch(/Arduino/i);
    expect(m.controller.requestedPart).toBe('ARDUINO-UNO-R3');
    expect(m.supply.railVolts).toBe(5);
    expect(m.supply.source).toBe('usb');
    expect(m.supply.sourceLabel).toMatch(/USB/i);
    expect(m.supply.rails).toEqual([{ volts: 3.3, name: 'logic' }]);
    expect(m.functions).toEqual([
      { tag: 'gps', label: 'gps', count: 1 },
      { tag: 'button', label: 'button', count: 2 },
    ]);
    expect(m.constraints).toHaveLength(5);
    expect(m.constraints.join('\n')).toContain('$40');
    expect(m.constraints.join('\n')).toContain('handlebar mount');
  });

  it('provenance is truthful: yourWords carries ONLY supplied verbatim input; designNotes carries the synthesized notes', () => {
    const req = applyRequirementsDefaults({ notes: 'synthesized summary', functions: ['button'] });
    const m = requirementsReviewModel(req, { yourWords: ['my exact words'] });
    expect(m.yourWords).toEqual(['my exact words']);
    expect(m.designNotes).toBe('synthesized summary');
    // with no supplied verbatim input, yourWords is EMPTY — synthesized text never leaks into it
    expect(requirementsReviewModel(req).yourWords).toEqual([]);
  });

  it('functions without an attributed count carry count undefined (legacy io-derived quantity)', () => {
    const req = applyRequirementsDefaults({ functions: ['button'] });
    expect(requirementsReviewModel(req).functions[0]?.count).toBeUndefined();
  });

  it('derives unresolved BLOCKING information: rail 0, source unspecified, family other with no part', () => {
    const req = applyRequirementsDefaults({
      mcu: { family: 'other' },
      supply: { railVolts: 0, source: 'unspecified' },
    });
    const m = requirementsReviewModel(req);
    const joined = m.unresolved.join('\n');
    expect(m.unresolved.length).toBe(3);
    expect(m.blocking).toBe(true);
    expect(joined).toContain('rail voltage');
    expect(joined).toContain('power source');
    expect(joined).toContain('microcontroller');
  });

  it('a fully-pinned supply/controller yields no unresolved entries and blocking false', () => {
    const req = applyRequirementsDefaults({
      mcu: { family: 'rp2040' },
      supply: { railVolts: 3.3, source: 'usb' },
    });
    const m = requirementsReviewModel(req);
    expect(m.unresolved).toEqual([]);
    expect(m.blocking).toBe(false);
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
      { ref: 'U2', kind: 'gps', mpn: 'NEO-6M', provider: 'fixture', pins: [] },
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

  it('maps withheld power to endpoint + novice partLabel + reason + status; checks carry the honesty word', () => {
    const m = designPresentationModel(baseResult);
    expect(m.withheldPower).toEqual([
      {
        endpoint: 'U2.VCC',
        partLabel: 'NEO-6M', // the ref resolved to the part the novice recognizes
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

  it('derives the status summary and required actions (what / why / next) from the honest surfaces', () => {
    const m = designPresentationModel(baseResult);
    expect(m.status.overall).toBe('requires-attention');
    expect(m.status.label).toBe('Requires attention');
    expect(m.status.parts).toBe(2);
    expect(m.status.connections).toBe(2);
    expect(m.status.withheld).toBe(1);
    expect(m.status.omittedOrUnresolved).toBe(2); // 1 coverage + 1 deduped unrepresentable
    expect(m.requiredActions).toHaveLength(2); // the withheld tie + the omitted request
    expect(m.requiredActions[0]?.what).toContain('NEO-6M');
    expect(m.requiredActions[0]?.whyItMatters).toContain('3.3V');
    expect(m.requiredActions[0]?.nextStep).toMatch(/regulator|supply/i);
    expect(m.requiredActions[1]?.what).toContain('speaker (function)');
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

  it('absent optional fields normalize to empty, and a clean result is Ready for review', () => {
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
    expect(m.status.overall).toBe('ready-for-review');
    expect(m.status.label).toBe('Ready for review');
    expect(m.requiredActions).toEqual([]);
  });
});
