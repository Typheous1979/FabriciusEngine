import { describe, it, expect } from 'vitest';
import {
  makeCheckContext,
  ledResistorValue,
  pullupPresent,
  constraintSupplyRail,
  constraintThroughHole,
  constraintMaxCurrent,
  constraintBattery,
  constraintFormFactor,
  constraintBudget,
} from '../src/evals/checks';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { applyRequirementsDefaults } from '../src/shared/models';
import { normalizeAttributeValue } from '../src/modules/search/normalize';
import type {
  Part,
  ParametricAttribute,
  BillOfMaterials,
  Netlist,
  Requirements,
  CheckContext,
} from '../src/evals/checks';

// M2 increment 3: the DATA-DEPENDENT checks. These are where the satisfied | violated | unknown
// trichotomy earns its keep. The highest-value rows in each table are the two faces of `unknown`:
//   - the attribute is MISSING (sparsity, ADR-0006) -> unknown, and
//   - the deciding input is unspecified (e.g. an unset rail / an unrequested constraint) -> unknown,
// neither of which may be silently passed nor counted as a failure.

const provider = new FixtureComponentSearchProvider();
const recommender = new TrivialRecommender();

function attr(key: string, label: string, raw: string): ParametricAttribute {
  const n = normalizeAttributeValue(raw);
  return { key, label, rawValue: raw, value: n.value, unit: n.unit, displayValue: raw };
}

function part(mpn: string, attrs: ParametricAttribute[]): Part {
  return {
    mpn,
    manufacturer: 'Acme',
    description: mpn,
    category: 'Test',
    provider: 'fixture',
    providerPartId: `fx-${mpn}`,
    attributes: attrs,
  };
}

/** A context over a hand-built parts map. BOM lists the design's parts; netlist optional. */
function ctxOf(args: {
  req: Partial<Requirements>;
  parts: Part[];
  netlist?: Netlist;
}): CheckContext {
  const map = new Map(args.parts.map((p) => [p.mpn, p]));
  const bom: BillOfMaterials = {
    lines: args.parts.map((p) => ({ mpn: p.mpn, provider: p.provider, quantity: 1, role: 'part' })),
  };
  const netlist: Netlist = args.netlist ?? { components: [], nets: [] };
  return makeCheckContext({ requirements: applyRequirementsDefaults(args.req), bom, netlist, parts: map });
}

// A minimal MCU -> R -> LED netlist; the resistor's mpn/Vf/If are supplied by the parts map.
function ledNetlist(): Netlist {
  return {
    components: [
      { ref: 'U1', kind: 'mcu', mpn: 'MCU', pins: [{ id: 'GPIO1', name: 'GPIO1', role: 'GPIO' }] },
      {
        ref: 'R1',
        kind: 'resistor',
        mpn: 'RES',
        pins: [
          { id: '1', name: 'p1', role: 'passive' },
          { id: '2', name: 'p2', role: 'passive' },
        ],
      },
      {
        ref: 'D1',
        kind: 'led',
        mpn: 'LED',
        pins: [
          { id: 'A', name: 'a', role: 'signal' },
          { id: 'K', name: 'k', role: 'passive' },
        ],
      },
    ],
    nets: [
      { name: 'DRIVE', connections: [{ component: 'U1', pin: 'GPIO1' }, { component: 'R1', pin: '1' }] },
      { name: 'ANODE', connections: [{ component: 'R1', pin: '2' }, { component: 'D1', pin: 'A' }] },
      { name: 'GND', connections: [{ component: 'D1', pin: 'K' }] },
    ],
  };
}

describe('led-resistor-value (Ohm law trichotomy)', () => {
  const led = (vf?: string, ifc?: string): Part =>
    part('LED', [
      ...(vf ? [attr('forward_voltage', 'Vf', vf)] : []),
      ...(ifc ? [attr('forward_current', 'If', ifc)] : []),
    ]);
  const mcu = part('MCU', []);

  it('satisfied on the real fixture artifact (R=220Ω >= Rmin)', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'indicator-display',
      mcu: { family: 'esp32' },
      supply: { railVolts: 3.3, source: 'usb' },
      functions: ['display-led'],
    });
    const { bom, netlist } = await recommender.recommend(req, provider);
    const map = new Map<string, Part>();
    for (const l of bom.lines) {
      const p = await provider.getByMpn(l.mpn);
      if (p) map.set(l.mpn, p);
    }
    const ctx = makeCheckContext({ requirements: req, bom, netlist, parts: map });
    expect(ledResistorValue(ctx).status).toBe('satisfied');
  });

  it('violated when the resistor is too small for the rail/Vf/If', () => {
    const ctx = ctxOf({
      req: { supply: { railVolts: 3.3, source: 'usb' } },
      parts: [mcu, part('RES', [attr('resistance', 'R', '10 Ohms')]), led('2.0 V', '20 mA')],
      netlist: ledNetlist(),
    });
    // Rmin = (3.3-2.0)/0.02 = 65Ω; 10Ω < 65Ω -> violated.
    expect(ledResistorValue(ctx).status).toBe('violated');
  });

  it('unknown when the LED forward-voltage attribute is missing (data-absent)', () => {
    const ctx = ctxOf({
      req: { supply: { railVolts: 3.3, source: 'usb' } },
      parts: [mcu, part('RES', [attr('resistance', 'R', '220 Ohms')]), led(undefined, '20 mA')],
      netlist: ledNetlist(),
    });
    expect(ledResistorValue(ctx).status).toBe('unknown');
  });

  it('unknown when the supply rail is unspecified (railVolts = 0)', () => {
    const ctx = ctxOf({
      req: { supply: { railVolts: 0, source: 'unspecified' } },
      parts: [mcu, part('RES', [attr('resistance', 'R', '220 Ohms')]), led('2.0 V', '20 mA')],
      netlist: ledNetlist(),
    });
    expect(ledResistorValue(ctx).status).toBe('unknown');
  });

  it('satisfied vacuously when there is no LED', () => {
    const ctx = ctxOf({ req: { supply: { railVolts: 3.3, source: 'usb' } }, parts: [mcu] });
    expect(ledResistorValue(ctx).status).toBe('satisfied');
  });
});

describe('pullup-present (I2C-scoped)', () => {
  it('satisfied (N/A) when no I2C bus is declared', () => {
    const ctx = ctxOf({ req: { io: { ...zeroIo(), i2c: 0 } }, parts: [] });
    expect(pullupPresent(ctx).status).toBe('satisfied');
  });

  it('satisfied when an I2C bus has a resistor tied to VCC', () => {
    const netlist: Netlist = {
      components: [
        { ref: 'U1', kind: 'mcu', pins: [{ id: 'VCC', name: 'VCC', role: 'power' }] },
        { ref: 'R1', kind: 'resistor', pins: [{ id: '1', name: 'p1', role: 'passive' }] },
      ],
      nets: [{ name: 'VCC', connections: [{ component: 'U1', pin: 'VCC' }, { component: 'R1', pin: '1' }] }],
    };
    const ctx = ctxOf({ req: { io: { ...zeroIo(), i2c: 1 } }, parts: [], netlist });
    expect(pullupPresent(ctx).status).toBe('satisfied');
  });

  it('violated when an I2C bus is declared but no pull-up to VCC exists', () => {
    const netlist: Netlist = {
      components: [{ ref: 'U1', kind: 'mcu', pins: [{ id: 'VCC', name: 'VCC', role: 'power' }] }],
      nets: [{ name: 'VCC', connections: [{ component: 'U1', pin: 'VCC' }] }],
    };
    const ctx = ctxOf({ req: { io: { ...zeroIo(), i2c: 1 } }, parts: [], netlist });
    expect(pullupPresent(ctx).status).toBe('violated');
  });
});

describe('constraint-supply-rail', () => {
  const railReq = { supply: { railVolts: 3.3, source: 'usb' as const } };
  const cases: { name: string; req: Partial<Requirements>; parts: Part[]; expected: string }[] = [
    { name: 'satisfied: part rated at the rail', req: railReq, parts: [part('P', [attr('supply_voltage', 'V', '3.3 V')])], expected: 'satisfied' },
    { name: 'violated: 5V part on a 3.3V rail', req: railReq, parts: [part('P', [attr('supply_voltage', 'V', '5.0 V')])], expected: 'violated' },
    { name: 'unknown (missing attr): part has no supply_voltage', req: railReq, parts: [part('P', [attr('package', 'Pkg', 'Module')])], expected: 'unknown' },
    { name: 'unknown (rail unspecified): railVolts = 0', req: { supply: { railVolts: 0, source: 'unspecified' } }, parts: [part('P', [attr('supply_voltage', 'V', '3.3 V')])], expected: 'unknown' },
  ];
  for (const c of cases) {
    it(c.name, () => {
      expect(constraintSupplyRail(ctxOf({ req: c.req, parts: c.parts })).status).toBe(c.expected);
    });
  }
});

describe('constraint-through-hole', () => {
  const tht = [{ kind: 'through-hole-only' as const, value: true }];
  const cases: { name: string; req: Partial<Requirements>; parts: Part[]; expected: string }[] = [
    { name: 'satisfied: all parts THT (Axial / Through Hole)', req: { constraints: tht }, parts: [part('R', [attr('package', 'Pkg', 'Axial')]), part('D', [attr('package', 'Pkg', 'Through Hole')])], expected: 'satisfied' },
    { name: 'violated: an SMD (0805) part', req: { constraints: tht }, parts: [part('R', [attr('package', 'Pkg', '0805')])], expected: 'violated' },
    { name: 'unknown (missing attr): part has no package', req: { constraints: tht }, parts: [part('P', [attr('supply_voltage', 'V', '3.3 V')])], expected: 'unknown' },
    { name: 'unknown (not requested): no through-hole-only constraint', req: { constraints: [] }, parts: [part('R', [attr('package', 'Pkg', 'Axial')])], expected: 'unknown' },
  ];
  for (const c of cases) {
    it(c.name, () => {
      expect(constraintThroughHole(ctxOf({ req: c.req, parts: c.parts })).status).toBe(c.expected);
    });
  }
});

describe('constraint-max-current', () => {
  it('unknown (not requested)', () => {
    expect(constraintMaxCurrent(ctxOf({ req: { constraints: [] }, parts: [part('P', [])] })).status).toBe('unknown');
  });
  it('unknown when current specs are absent (sparse catalog)', () => {
    const ctx = ctxOf({ req: { constraints: [{ kind: 'max-current-ma', value: 500 }] }, parts: [part('P', [attr('supply_voltage', 'V', '3.3 V')])] });
    expect(constraintMaxCurrent(ctx).status).toBe('unknown');
  });
});

describe('constraint-battery', () => {
  const batt = [{ kind: 'battery-powered' as const, value: true }];
  it('satisfied when battery-powered with a defined rail', () => {
    const ctx = ctxOf({ req: { constraints: batt, supply: { railVolts: 3.3, source: 'battery' } }, parts: [] });
    expect(constraintBattery(ctx).status).toBe('satisfied');
  });
  it('violated when battery-powered but sourced from mains-adapter', () => {
    const ctx = ctxOf({ req: { constraints: batt, supply: { railVolts: 5, source: 'mains-adapter' } }, parts: [] });
    expect(constraintBattery(ctx).status).toBe('violated');
  });
  it('unknown when battery-powered but the rail is unspecified', () => {
    const ctx = ctxOf({ req: { constraints: batt, supply: { railVolts: 0, source: 'unspecified' } }, parts: [] });
    expect(constraintBattery(ctx).status).toBe('unknown');
  });
  it('unknown (not requested)', () => {
    expect(constraintBattery(ctxOf({ req: { constraints: [] }, parts: [] })).status).toBe('unknown');
  });
});

describe('constraint-form-factor (honest unknown)', () => {
  it('unknown when requested (free-form string, not mechanically decidable in v1)', () => {
    const ctx = ctxOf({ req: { constraints: [{ kind: 'form-factor', value: 'fits in an Altoids tin' }] }, parts: [] });
    expect(constraintFormFactor(ctx).status).toBe('unknown');
  });
  it('unknown (not requested)', () => {
    expect(constraintFormFactor(ctxOf({ req: { constraints: [] }, parts: [] })).status).toBe('unknown');
  });
});

describe('constraint-budget (always unknown — no price field, decision 1)', () => {
  it('unknown when a budget is requested (Part has no price field in v1)', () => {
    const ctx = ctxOf({ req: { constraints: [{ kind: 'budget', maxUsd: 30 }] }, parts: [part('P', [])] });
    expect(constraintBudget(ctx).status).toBe('unknown');
  });
  it('unknown (not requested)', () => {
    expect(constraintBudget(ctxOf({ req: { constraints: [] }, parts: [] })).status).toBe('unknown');
  });
});

function zeroIo() {
  return { digitalIn: 0, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 };
}
