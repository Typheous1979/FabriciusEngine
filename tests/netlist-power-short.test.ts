// netlistGraph power/GND short detection (fix for the confirmed false-negative: a 'power' pin shorted
// to a 'GND' pin on the same net previously scored 'satisfied'). A net carrying both a power-role pin
// and a GND-role pin is a short -> violated. Correct designs (power pins on a VCC net, GND pins on a
// GND net) and the I2C pull-up topology (VCC net = power pin + passive resistor pins) must stay clean.

import { describe, it, expect } from 'vitest';
import { netlistGraph } from '../src/evals/checks/structural';
import { makeCheckContext } from '../src/evals/checks/context';
import { applyRequirementsDefaults } from '../src/shared/models/requirements';
import type { Netlist } from '../src/shared/models/netlist';

function run(netlist: Netlist) {
  const ctx = makeCheckContext({
    requirements: applyRequirementsDefaults({}),
    bom: { lines: [] },
    netlist,
    parts: new Map(),
  });
  return netlistGraph(ctx);
}

describe('netlistGraph — power/GND short', () => {
  it('flags a power pin and a GND pin on the SAME net (VCC shorted to GND) as violated', () => {
    const netlist: Netlist = {
      components: [
        {
          ref: 'U1',
          kind: 'mcu',
          pins: [
            { id: 'VCC', name: 'VCC', role: 'power' },
            { id: 'GND', name: 'GND', role: 'GND' },
          ],
        },
      ],
      nets: [{ name: 'PWR', connections: [{ component: 'U1', pin: 'VCC' }, { component: 'U1', pin: 'GND' }] }],
    };
    const r = run(netlist);
    expect(r.status).toBe('violated');
    expect(r.detail).toContain('power/GND short on net PWR');
    expect(r.detail).toContain('U1.VCC');
    expect(r.detail).toContain('U1.GND');
  });

  it('regression: a correct design (power pins on VCC, GND pins on GND, separate nets) stays satisfied', () => {
    const netlist: Netlist = {
      components: [
        {
          ref: 'U1',
          kind: 'mcu',
          pins: [
            { id: 'VCC', name: 'VCC', role: 'power' },
            { id: 'GND', name: 'GND', role: 'GND' },
          ],
        },
        {
          ref: 'U2',
          kind: 'sensor',
          pins: [
            { id: 'VCC', name: 'VCC', role: 'power' },
            { id: 'GND', name: 'GND', role: 'GND' },
          ],
        },
      ],
      nets: [
        { name: 'VCC', connections: [{ component: 'U1', pin: 'VCC' }, { component: 'U2', pin: 'VCC' }] },
        { name: 'GND', connections: [{ component: 'U1', pin: 'GND' }, { component: 'U2', pin: 'GND' }] },
      ],
    };
    expect(run(netlist).status).toBe('satisfied');
  });

  it('regression: the I2C pull-up topology (VCC net = power pin + passive resistor pins) is NOT a short', () => {
    const netlist: Netlist = {
      components: [
        {
          ref: 'U1',
          kind: 'mcu',
          pins: [
            { id: 'VCC', name: 'VCC', role: 'power' },
            { id: 'GND', name: 'GND', role: 'GND' },
            { id: 'SDA', name: 'SDA', role: 'signal' },
            { id: 'SCL', name: 'SCL', role: 'signal' },
          ],
        },
        { ref: 'RPU1', kind: 'resistor', pins: [{ id: '1', name: 'p1', role: 'passive' }, { id: '2', name: 'p2', role: 'passive' }] },
        { ref: 'RPU2', kind: 'resistor', pins: [{ id: '1', name: 'p1', role: 'passive' }, { id: '2', name: 'p2', role: 'passive' }] },
      ],
      nets: [
        // VCC rail carries the power pin and the two pull-up resistor tops (passive) — no GND pin.
        { name: 'VCC', connections: [{ component: 'U1', pin: 'VCC' }, { component: 'RPU1', pin: '1' }, { component: 'RPU2', pin: '1' }] },
        { name: 'GND', connections: [{ component: 'U1', pin: 'GND' }] },
        { name: 'I2C_SDA', connections: [{ component: 'U1', pin: 'SDA' }, { component: 'RPU1', pin: '2' }] },
        { name: 'I2C_SCL', connections: [{ component: 'U1', pin: 'SCL' }, { component: 'RPU2', pin: '2' }] },
      ],
    };
    expect(run(netlist).status).toBe('satisfied');
  });
});
