import { describe, it, expect } from 'vitest';
import {
  applyRequirementsDefaults,
  validateRequirements,
  validatePart,
  validateNetlist,
  validateBom,
} from '../src/shared/models';

describe('Requirements schema', () => {
  const validReq = applyRequirementsDefaults({
    projectType: 'sensor-logger',
    mcu: { family: 'esp32' },
    supply: { railVolts: 3.3, source: 'usb' },
    functions: ['temperature'],
    constraints: [{ kind: 'budget', maxUsd: 30 }],
  });

  it('accepts a valid Requirements (with defaults applied)', () => {
    expect(validateRequirements(validReq).valid).toBe(true);
  });

  it('rejects an unknown projectType', () => {
    const bad = { ...validReq, projectType: 'nonsense' };
    const result = validateRequirements(bad);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('rejects missing io counts', () => {
    const { io: _omitIo, ...noIo } = validReq;
    expect(validateRequirements(noIo).valid).toBe(false);
  });
});

describe('Part schema', () => {
  const validPart = {
    mpn: 'DHT22',
    manufacturer: 'Aosong',
    description: 'temperature sensor',
    category: 'sensors',
    provider: 'fixture',
    providerPartId: 'fx-dht22',
    attributes: [
      { key: 'supply_voltage', label: 'Voltage - Supply', rawValue: '3.3 V', value: 3.3, unit: 'V', displayValue: '3.3 V' },
    ],
  };

  it('accepts a valid Part', () => {
    expect(validatePart(validPart).valid).toBe(true);
  });

  it('rejects a Part with no mpn', () => {
    const { mpn: _omitMpn, ...noMpn } = validPart;
    expect(validatePart(noMpn).valid).toBe(false);
  });
});

describe('Netlist schema', () => {
  const validNetlist = {
    components: [
      { ref: 'D1', kind: 'led', pins: [{ id: 'a', name: 'anode', role: 'signal' }, { id: 'k', name: 'cathode', role: 'passive' }] },
      { ref: 'R1', kind: 'resistor', pins: [{ id: '1', name: 'p1', role: 'passive' }, { id: '2', name: 'p2', role: 'passive' }] },
    ],
    nets: [
      { name: 'GPIO13', connections: [{ component: 'D1', pin: 'a' }] },
      { name: 'GND', connections: [{ component: 'D1', pin: 'k' }, { component: 'R1', pin: '2' }] },
    ],
  };

  it('accepts a valid Netlist', () => {
    expect(validateNetlist(validNetlist).valid).toBe(true);
  });

  it('rejects a pin with an out-of-enum role', () => {
    const badRole = {
      components: [{ ref: 'D1', kind: 'led', pins: [{ id: 'a', name: 'anode', role: 'POWER' }] }],
      nets: [],
    };
    expect(validateNetlist(badRole).valid).toBe(false);
  });
});

describe('BillOfMaterials schema', () => {
  it('accepts a valid BOM', () => {
    const bom = { lines: [{ mpn: 'DHT22', provider: 'fixture', quantity: 1, role: 'sensor' }] };
    expect(validateBom(bom).valid).toBe(true);
  });

  it('rejects a zero quantity', () => {
    const bom = { lines: [{ mpn: 'DHT22', provider: 'fixture', quantity: 0, role: 'sensor' }] };
    expect(validateBom(bom).valid).toBe(false);
  });
});
