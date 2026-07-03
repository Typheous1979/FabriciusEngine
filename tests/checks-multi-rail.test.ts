// Multi-rail rail-awareness (#22, checks-only). The rail-consuming checks match each part to SOME declared
// rail instead of one scalar — stopping silent power flattening — while staying BYTE-IDENTICAL when `rails`
// is absent (the property that keeps the 34 locked eval JSONs valid and eval 9/9). Two faces proved side by
// side: a multi-rail design SATISFIES where the same parts single-rail (flattened) VIOLATE.
// Honest ceiling (asserted): this is coverage-match (declared rails cover all part voltages), NOT
// connection-match (each part wired to its rail) — the netlist has no rail identity, so ledResistorValue
// returns `unknown` under multi-rail rather than guessing which rail feeds the LED.

import { describe, it, expect } from 'vitest';
import { makeCheckContext, constraintSupplyRail, ledResistorValue } from '../src/checks';
import { applyRequirementsDefaults } from '../src/shared/models';
import { normalizeAttributeValue } from '../src/modules/search/normalize';
import type { Part, ParametricAttribute, BillOfMaterials, Netlist, Requirements, CheckContext } from '../src/checks';

function attr(key: string, label: string, raw: string): ParametricAttribute {
  const n = normalizeAttributeValue(raw);
  return { key, label, rawValue: raw, value: n.value, unit: n.unit, displayValue: raw };
}
function part(mpn: string, attrs: ParametricAttribute[]): Part {
  return { mpn, manufacturer: 'Acme', description: mpn, category: 'Test', provider: 'fixture', providerPartId: `fx-${mpn}`, attributes: attrs };
}
function ctxOf(args: { req: Partial<Requirements>; parts: Part[]; netlist?: Netlist }): CheckContext {
  const map = new Map(args.parts.map((p) => [p.mpn, p]));
  const bom: BillOfMaterials = { lines: args.parts.map((p) => ({ mpn: p.mpn, provider: p.provider, quantity: 1, role: 'part' })) };
  const netlist: Netlist = args.netlist ?? { components: [], nets: [] };
  return makeCheckContext({ requirements: applyRequirementsDefaults(args.req), bom, netlist, parts: map });
}

const p5 = part('P5V', [attr('supply_voltage', 'V', '5.0 V')]);
const p33 = part('P3V3', [attr('supply_voltage', 'V', '3.3 V')]);

describe('constraint-supply-rail — rail-aware match (the flattening fix) vs single-rail flattening', () => {
  it('multi-rail: a 5V part AND a 3.3V part each match SOME declared rail -> satisfied', () => {
    const ctx = ctxOf({
      req: { supply: { railVolts: 3.3, source: 'usb', rails: [{ volts: 5 }, { volts: 3.3 }] } },
      parts: [p5, p33],
    });
    expect(constraintSupplyRail(ctx).status).toBe('satisfied');
  });

  it('single-rail (flattened): the SAME parts on a 3.3V scalar -> violated (the 5V part mismatches)', () => {
    const ctx = ctxOf({
      req: { supply: { railVolts: 3.3, source: 'usb' } }, // no rails -> scalar fallback
      parts: [p5, p33],
    });
    expect(constraintSupplyRail(ctx).status).toBe('violated');
  });
});

describe('constraint-supply-rail — single-rail fallback is BYTE-IDENTICAL to pre-#22 (rails absent)', () => {
  it('satisfied: a part rated at the scalar rail', () => {
    const ctx = ctxOf({ req: { supply: { railVolts: 3.3, source: 'usb' } }, parts: [p33] });
    expect(constraintSupplyRail(ctx).status).toBe('satisfied');
  });
  it('violated: a 5V part on a 3.3V scalar rail', () => {
    const ctx = ctxOf({ req: { supply: { railVolts: 3.3, source: 'usb' } }, parts: [p5] });
    expect(constraintSupplyRail(ctx).status).toBe('violated');
  });
  it('unknown: railVolts = 0 and no rails (rail unspecified)', () => {
    const ctx = ctxOf({ req: { supply: { railVolts: 0, source: 'unspecified' } }, parts: [p33] });
    expect(constraintSupplyRail(ctx).status).toBe('unknown');
  });
  it('an empty rails array also falls back to the scalar (still violated for the 5V part)', () => {
    const ctx = ctxOf({ req: { supply: { railVolts: 3.3, source: 'usb', rails: [] } }, parts: [p5] });
    expect(constraintSupplyRail(ctx).status).toBe('violated');
  });
});

describe('led-resistor-value — honest not-determined under multi-rail (no netlist rail identity)', () => {
  const mcu = part('MCU', []);
  const res = part('RES', [attr('resistance', 'R', '10 Ohms')]);
  const led = part('LED', [attr('forward_voltage', 'Vf', '2.0 V'), attr('forward_current', 'If', '20 mA')]);
  const ledNetlist = (): Netlist => ({
    components: [
      { ref: 'U1', kind: 'mcu', mpn: 'MCU', pins: [{ id: 'GPIO1', name: 'GPIO1', role: 'GPIO' }] },
      { ref: 'R1', kind: 'resistor', mpn: 'RES', pins: [{ id: '1', name: 'p1', role: 'passive' }, { id: '2', name: 'p2', role: 'passive' }] },
      { ref: 'D1', kind: 'led', mpn: 'LED', pins: [{ id: 'A', name: 'a', role: 'signal' }, { id: 'K', name: 'k', role: 'passive' }] },
    ],
    nets: [
      { name: 'DRIVE', connections: [{ component: 'U1', pin: 'GPIO1' }, { component: 'R1', pin: '1' }] },
      { name: 'ANODE', connections: [{ component: 'R1', pin: '2' }, { component: 'D1', pin: 'A' }] },
      { name: 'GND', connections: [{ component: 'D1', pin: 'K' }] },
    ],
  });

  it('single-rail: fully-specified LED sizing is DECIDABLE (R=10Ω < Rmin -> violated), unchanged', () => {
    const ctx = ctxOf({ req: { supply: { railVolts: 3.3, source: 'usb' } }, parts: [mcu, res, led], netlist: ledNetlist() });
    expect(ledResistorValue(ctx).status).toBe('violated');
  });

  it('multi-rail: the SAME fully-specified LED -> unknown (which rail feeds it is not determinable)', () => {
    const ctx = ctxOf({
      req: { supply: { railVolts: 3.3, source: 'usb', rails: [{ volts: 5 }, { volts: 3.3 }] } },
      parts: [mcu, res, led],
      netlist: ledNetlist(),
    });
    expect(ledResistorValue(ctx).status).toBe('unknown');
  });
});
