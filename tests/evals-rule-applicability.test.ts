import { describe, it, expect } from 'vitest';
import { runRules, applicableRuleIds, RULES, makeCheckContext } from '../src/checks';
import { scoreSuite, scoreScenario } from '../src/evals/scoring';
import { applyRequirementsDefaults } from '../src/shared/models';
import type { Requirements, Netlist, Part, CheckContext, ScenarioOutcome } from '../src/evals';

// Redesign increment 5: explicit rule APPLICABILITY. A rule that does not apply to a scenario is
// EXCLUDED from the denominator (not counted as a vacuous "satisfied" free pass). Plus the M3
// secondary signal: the suite's total decided-violation count (ADR-0013 §7).

const EMPTY_NET: Netlist = { components: [], nets: [] };

function ctxOf(req: Partial<Requirements>, netlist: Netlist = EMPTY_NET, parts: Part[] = []): CheckContext {
  const map = new Map(parts.map((p) => [p.mpn, p]));
  return makeCheckContext({
    requirements: applyRequirementsDefaults(req),
    bom: { lines: [] },
    netlist,
    parts: map,
  });
}

const ledNet: Netlist = {
  components: [
    { ref: 'U1', kind: 'mcu', pins: [{ id: 'GPIO1', name: 'g', role: 'GPIO' }] },
    { ref: 'D1', kind: 'led', pins: [{ id: 'A', name: 'a', role: 'signal' }] },
  ],
  nets: [],
};

describe('applicableRuleIds — N/A rules are excluded', () => {
  it('a bare scenario (no LED, no I²C, no functions, no constraints) applies only the universal rules', () => {
    const ids = applicableRuleIds(ctxOf({ supply: { railVolts: 3.3, source: 'usb' } }));
    expect(ids).toContain('parts-resolvable');
    expect(ids).toContain('bom-completeness');
    expect(ids).toContain('netlist-graph');
    expect(ids).toContain('constraint-supply-rail');
    // conditional rules are NOT applicable here:
    expect(ids).not.toContain('led-series-resistor');
    expect(ids).not.toContain('led-resistor-value');
    expect(ids).not.toContain('pullup-present');
    expect(ids).not.toContain('job-fitness');
    expect(ids).not.toContain('constraint-through-hole');
  });

  it('an LED makes the LED rules applicable', () => {
    const ids = applicableRuleIds(ctxOf({ supply: { railVolts: 3.3, source: 'usb' } }, ledNet));
    expect(ids).toContain('led-series-resistor');
    expect(ids).toContain('led-resistor-value');
  });

  it('an I²C bus makes pullup-present applicable', () => {
    expect(applicableRuleIds(ctxOf({ io: { ...zeroIo(), i2c: 1 } }))).toContain('pullup-present');
  });

  it('any requested function makes job-fitness applicable — incl. MCU-intrinsic (#35 widening)', () => {
    expect(applicableRuleIds(ctxOf({ functions: ['temperature'] }))).toContain('job-fitness');
    // #35 FLIP: wifi no longer makes the rule N/A — it is APPLICABLE, and satisfied via the family-aware
    // carve-out (esp32 provides it). The old test's intent is preserved in its new form: wifi on an ESP32
    // never yields a false defect.
    const wifiCtx = ctxOf({ functions: ['wifi'], mcu: { family: 'esp32' } });
    expect(applicableRuleIds(wifiCtx)).toContain('job-fitness');
    expect(runRules(wifiCtx).find((r) => r.id === 'job-fitness')?.status).toBe('satisfied');
  });

  it('an only-unmapped design RUNS job-fitness and is violated (#35 — the worst-case skip is gone)', () => {
    const ctx = ctxOf({ functions: ['motor-servo'], mcu: { family: 'esp32' } });
    expect(applicableRuleIds(ctx)).toContain('job-fitness');
    expect(runRules(ctx).find((r) => r.id === 'job-fitness')?.status).toBe('violated');
  });

  it('a requested constraint makes its rule applicable', () => {
    const ids = applicableRuleIds(ctxOf({ constraints: [{ kind: 'through-hole-only', value: true }] }));
    expect(ids).toContain('constraint-through-hole');
  });
});

describe('runRules — only applicable rules produce results', () => {
  it('result count equals the applicable-rule count', () => {
    const ctx = ctxOf({ supply: { railVolts: 3.3, source: 'usb' } });
    const results = runRules(ctx);
    expect(results).toHaveLength(applicableRuleIds(ctx).length);
    for (const r of results) {
      expect(RULES.some((rule) => rule.id === r.id)).toBe(true);
    }
  });
});

describe('scoreSuite — total decided-violation count (M3 secondary signal)', () => {
  it('sums the per-scenario violated counts across the suite', () => {
    const outcomes: ScenarioOutcome[] = [
      { scenarioId: 's1', archetype: 'a', score: scoreScenario([{ id: 'x', status: 'violated', detail: '' }, { id: 'y', status: 'violated', detail: '' }]) },
      { scenarioId: 's2', archetype: 'a', score: scoreScenario([{ id: 'x', status: 'satisfied', detail: '' }, { id: 'y', status: 'violated', detail: '' }]) },
      { scenarioId: 's3', archetype: 'b', score: scoreScenario([{ id: 'x', status: 'satisfied', detail: '' }]) },
    ];
    const suite = scoreSuite(outcomes);
    expect(suite.totalViolations).toBe(3); // 2 + 1 + 0
  });
});

function zeroIo() {
  return { digitalIn: 0, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 };
}
