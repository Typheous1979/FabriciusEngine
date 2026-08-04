// Operator live-review corrections (PR #93, four defects) — red-first over the EXACT live sequence:
//   1. "Actually use an LCD instead of the OLED" (LCD already accepted) is a REAFFIRMATION —
//      LCD stays, OLED is rejected, no contradiction, no clarification;
//   2. "ESP32 VDD" resolves the controller FAMILY — the generic microcontroller question is never
//      re-asked; only the exact board/module stays unresolved;
//   3. the interviewer acknowledges an unverified direct arrangement WITHOUT endorsing it and asks
//      the one narrow exact-board question;
//   4. extraction never invents a destination rail or toVolts from the source min/mid/nominal —
//      the direct claim feeds the family's logic rail, and the resolved part yields the 6.2 V vs
//      3.6 V design-incompatible violation.

import { describe, it, expect } from 'vitest';
import {
  resolveReaffirmations,
  inferredFamilyDecisions,
  mergeDecisions,
  activeContradictions,
} from '../src/modules/conversation/decision-ledger';
import type { DecisionRecord } from '../src/shared/models/conversation-decisions';
import {
  buildExtractionPrompt,
  normalizeDirectPower,
} from '../src/modules/conversation/conversation-module';
import { buildInterviewerSystem } from '../src/modules/conversation/interviewer';
import { buildCompletionJudgmentPrompt, READY_FOR_REVIEW_MESSAGE } from '../src/modules/conversation/completion-judgment';
import { handleTurn, type ApiDeps } from '../src/api/handlers';
import { initialContinuationState } from '../src/api/contract';
import { applyRequirementsDefaults } from '../src/shared/models';
import { assessGenerationEligibility } from '../src/application/generation-eligibility';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import type { CompletionJudgment } from '../src/shared/models';

const rec = (topic: string, kind: DecisionRecord['kind'], detail: string): DecisionRecord => ({
  topic,
  kind,
  detail,
});

// ---- 1. reaffirmation vs contradiction -------------------------------------------------------------

describe('resolveReaffirmations — "X instead of Y" where X is the accepted decision', () => {
  const accepted = [rec('display', 'decision', '16x2 LCD display')];

  it('the exact live message reaffirms LCD, rejects OLED, and drops the false contradiction', () => {
    const withFalseContradiction = mergeDecisions(accepted, [
      rec('display', 'contradiction', 'LCD requested but OLED mentioned'),
    ]);
    const resolved = resolveReaffirmations(
      withFalseContradiction,
      'Actually use an LCD instead of the OLED.',
    );
    expect(activeContradictions(resolved)).toEqual([]);
    // the contradiction never evicted the decision it questioned (merge keeps both; the
    // reaffirmation then drops the contradiction)
    expect(resolved.some((d) => d.kind === 'decision' && /lcd/i.test(d.detail))).toBe(true);
    expect(resolved.some((d) => d.kind === 'rejection' && /oled/i.test(d.detail))).toBe(true);
  });

  it('a GENUINE switch ("use the OLED display instead of the LCD") is NOT a reaffirmation of LCD', () => {
    const resolved = resolveReaffirmations(accepted, 'Use the OLED display instead of the LCD.');
    // no reaffirmation fires (the accepted choice is on the REJECTED side) — the judge's ordinary
    // decision delta handles the correction; nothing here may flip it back
    expect(resolved).toEqual(accepted);
  });

  it('a genuine contradiction with no accepted decision stays active (scenario L unbroken)', () => {
    const contradicted = [rec('power source', 'contradiction', 'battery and USB-only both requested')];
    const resolved = resolveReaffirmations(
      contradicted,
      'A desk clock that is battery powered, but USB only please.',
    );
    expect(activeContradictions(resolved)).toHaveLength(1);
  });
});

describe('handleTurn — the exact live sequence never asks a display clarification', () => {
  function deps(judgment: CompletionJudgment, reply: string): ApiDeps {
    return {
      model: 'stub',
      keyConfigured: true,
      session: {
        nextTurn: () => Promise.resolve(reply),
        judge: () => Promise.resolve(judgment),
        extract: () => Promise.reject(new Error('unused')),
        recommend: () => Promise.reject(new Error('unused')),
        eligibility: () => Promise.reject(new Error('unused')),
      },
    };
  }

  it('a false contradiction on the reaffirmed topic cannot block ready-for-review', async () => {
    // state: LCD accepted; the judge (wrongly) reports a display contradiction AND terminates
    const result = await handleTurn(
      deps({ done: true, sufficient: true, decisions: [rec('display', 'contradiction', 'LCD vs OLED')] }, 'unused'),
      {
        state: {
          ...initialContinuationState(),
          transcript: { turns: [{ role: 'user', content: 'Actually use an LCD instead of the OLED.' }] },
          decisions: [rec('display', 'decision', '16x2 LCD display')],
        },
      },
    );
    const body = result.body as { reply: string; state: { decisions?: DecisionRecord[] } };
    expect(body.reply).toBe(READY_FOR_REVIEW_MESSAGE);
    expect((body.state.decisions ?? []).some((d) => d.kind === 'rejection' && /oled/i.test(d.detail))).toBe(
      true,
    );
  });
});

// ---- 2. evidence-bearing family references ---------------------------------------------------------

describe('inferredFamilyDecisions — controller-pin references resolve the family', () => {
  it('"ESP32 VDD" resolves family ESP32 with the exact part left unresolved', () => {
    const inferred = inferredFamilyDecisions('connected straight to the ESP32 VDD. Do not use a regulator.', []);
    expect(inferred).toHaveLength(1);
    expect(inferred[0].topic).toBe('microcontroller');
    expect(inferred[0].kind).toBe('decision');
    expect(inferred[0].detail).toMatch(/ESP32 family/);
    expect(inferred[0].detail).toMatch(/exact board or module not yet named/i);
  });

  it('"Pico VSYS" and "Arduino VIN" resolve their families', () => {
    expect(inferredFamilyDecisions('wire it to the Pico VSYS pin', [])[0]?.detail).toMatch(/Pico family/i);
    expect(inferredFamilyDecisions('into the Arduino VIN', [])[0]?.detail).toMatch(/Arduino family/i);
  });

  it('a bare family word without a pin reference infers nothing', () => {
    expect(inferredFamilyDecisions('maybe an esp32 would be nice someday', [])).toEqual([]);
  });

  it('never downgrades an existing more-specific decision', () => {
    const existing = [rec('microcontroller', 'decision', 'ESP32-WROOM-32')];
    expect(inferredFamilyDecisions('straight to the ESP32 VDD', existing)).toEqual([]);
  });
});

// ---- 3. prompt locks -------------------------------------------------------------------------------

describe('prompt locks — the four live corrections', () => {
  it('the interviewer never re-asks a pin-resolved family and never endorses an unverified arrangement', () => {
    const system = buildInterviewerSystem('web');
    expect(system).toMatch(/settles the controller FAMILY/i);
    expect(system).toMatch(/Which exact ESP32 board or module are you using\?/);
    expect(system).toMatch(/never present a recorded-but-unverified electrical arrangement as settled or safe/i);
    // INTENT SHIFT (adversary turn-cap correction): the acknowledgement states the check WILL
    // happen against the exact board — it must never read as "I need it before we can continue",
    // which is the wording that produced the live deadlock.
    expect(system).toMatch(/checked against the exact board/i);
    expect(system).not.toMatch(/before this can be checked/i);
    expect(system).toMatch(/never call it valid, suitable, or finalized/i);
  });

  it('the judge prompt teaches reaffirmation vs genuine contradiction', () => {
    const prompt = buildCompletionJudgmentPrompt({ turns: [] });
    expect(prompt).toMatch(/REAFFIRMATION/);
    expect(prompt).toMatch(/genuinely incompatible/i);
  });

  it('the extraction prompt bans source-derived toVolts/rails and teaches pin-reference families', () => {
    const prompt = buildExtractionPrompt({ turns: [] });
    expect(prompt).toMatch(/never set toVolts or railVolts to the source's minimum/i);
    expect(prompt).toMatch(/resolves mcu\.family/);
  });
});

// ---- 4. direct-path representation: no invented destination rail -----------------------------------

describe('normalizeDirectPower — invented source-derived toVolts/railVolts are repaired', () => {
  const userText =
    'Four alkaline AA cells, 4.8 to 6.2 volts, connected straight to the ESP32 VDD. Do not use a regulator.';

  const invented = () => ({
    mcu: { family: 'esp32' as const },
    supply: {
      railVolts: 4.8, // invented from the source minimum
      source: 'battery' as const,
      sourceVolts: { chemistry: 'alkaline' as const, cellCount: 4, minVolts: 4.8, maxVolts: 6.2 },
      transitions: [{ fromVolts: 6, toVolts: 4.8, via: 'board-intrinsic' as const, inputPath: 'VDD' }],
    },
  });

  it('repairs the invented 4.8 V rail and toVolts to the family logic voltage', () => {
    const fixed = normalizeDirectPower(invented(), userText);
    expect(fixed.supply?.railVolts).toBe(3.3);
    expect(fixed.supply?.transitions?.[0].toVolts).toBe(3.3);
    // the source range and the direct claim are preserved exactly
    expect(fixed.supply?.sourceVolts).toEqual(invented().supply.sourceVolts);
    expect(fixed.supply?.transitions?.[0].inputPath).toBe('VDD');
  });

  it('keeps a voltage the person literally stated as a rail', () => {
    const stated = normalizeDirectPower(invented(), 'I want a 4.8 volt rail from four cells at 4.8 to 6.2 volts.');
    expect(stated.supply?.railVolts).toBe(4.8);
  });

  it('leaves already-correct shapes untouched', () => {
    const correct = {
      mcu: { family: 'esp32' as const },
      supply: {
        railVolts: 3.3,
        source: 'battery' as const,
        sourceVolts: { chemistry: 'alkaline' as const, cellCount: 4, minVolts: 4.8, maxVolts: 6.2 },
        transitions: [{ toVolts: 3.3, via: 'board-intrinsic' as const, inputPath: 'VDD' }],
      },
    };
    expect(normalizeDirectPower(structuredClone(correct), userText)).toEqual(correct);
  });

  it('the repaired direct claim yields the 6.2 V vs 3.6 V design-incompatible violation', async () => {
    const req = applyRequirementsDefaults({
      ...normalizeDirectPower(invented(), userText),
      mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
      io: { digitalIn: 0, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 1, spi: 0, uart: 0 },
      functions: ['display-lcd'],
      constraints: [{ kind: 'battery-powered', value: true }],
    });
    const eligibility = await assessGenerationEligibility(req, new FixtureComponentSearchProvider());
    const violation = eligibility.blockers.find((b) => b.ownership === 'design-incompatible');
    expect(violation).toBeDefined();
    expect(violation?.message).toContain('the source can reach 6.2V but ESP32-WROOM-32 VDD accepts at most 3.6V');
  });
});
