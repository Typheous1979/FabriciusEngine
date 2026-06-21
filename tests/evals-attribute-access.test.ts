import { describe, it, expect } from 'vitest';
import { findAttribute, numericAttr, boolAttr, stringAttr } from '../src/checks/attr/attribute-access';
import { normalizeAttributeValue } from '../src/modules/search/normalize';
import type { Part, ParametricAttribute } from '../src/shared/models';

// Increment 1 (M2 deterministic core): typed, sparsity-safe accessors over a Part's sparse
// attribute list (ADR-0006). The load-bearing contract is `undefined === data-absent` — that is
// what the check layer maps to `unknown` (never silently passed). The highest-value cases below are
// the absence cases (missing attribute) versus the present-but-wrong-type cases.

function attr(key: string, label: string, raw: string): ParametricAttribute {
  const norm = normalizeAttributeValue(raw);
  return { key, label, rawValue: raw, value: norm.value, unit: norm.unit, displayValue: raw };
}

// A synthetic part exercising every value shape the normalizer can produce.
const part: Part = {
  mpn: 'TESTPART',
  manufacturer: 'Acme',
  description: 'synthetic test part',
  category: 'Test',
  provider: 'fixture',
  providerPartId: 'fx-test',
  attributes: [
    attr('supply_voltage', 'Voltage - Supply', '3.3 V'), // numeric + unit
    attr('forward_current', 'Current - Test', '20 mA'), // numeric + unit
    attr('package', 'Package / Case', 'Through Hole'), // plain string
    attr('code', 'Package Code', '0805'), // code-like string (NOT numeric, per normalizer)
    attr('interface', 'Interface', 'Single-wire'), // plain string
    attr('rohs', 'RoHS', 'Yes'), // boolean true
    attr('leaded', 'Leaded', 'No'), // boolean false
  ],
};

describe('findAttribute', () => {
  const cases: { name: string; key: string; expectFound: boolean }[] = [
    { name: 'present, exact key', key: 'supply_voltage', expectFound: true },
    { name: 'present, case-insensitive key', key: 'SUPPLY_VOLTAGE', expectFound: true },
    { name: 'absent key -> undefined', key: 'resistance', expectFound: false },
  ];
  for (const c of cases) {
    it(c.name, () => {
      const found = findAttribute(part, c.key);
      if (c.expectFound) {
        expect(found?.key).toBe(c.key.toLowerCase() === c.key ? c.key : 'supply_voltage');
      } else {
        expect(found).toBeUndefined();
      }
    });
  }
});

describe('numericAttr', () => {
  const cases: { name: string; key: string; expected: number | undefined }[] = [
    { name: 'present numeric (with unit) -> number', key: 'supply_voltage', expected: 3.3 },
    { name: 'present numeric current -> number', key: 'forward_current', expected: 20 },
    { name: 'present but string-valued -> undefined (not data-absent, but non-numeric)', key: 'interface', expected: undefined },
    { name: 'present code-like string ("0805") -> undefined (normalizer keeps it a string)', key: 'code', expected: undefined },
    { name: 'absent attribute -> undefined (data-absent)', key: 'resistance', expected: undefined },
  ];
  for (const c of cases) {
    it(c.name, () => {
      expect(numericAttr(part, c.key)).toBe(c.expected);
    });
  }
});

describe('boolAttr', () => {
  const cases: { name: string; key: string; expected: boolean | undefined }[] = [
    { name: 'present "Yes" -> true', key: 'rohs', expected: true },
    { name: 'present "No" -> false', key: 'leaded', expected: false },
    { name: 'present but numeric -> undefined', key: 'supply_voltage', expected: undefined },
    { name: 'absent attribute -> undefined', key: 'nonexistent', expected: undefined },
  ];
  for (const c of cases) {
    it(c.name, () => {
      expect(boolAttr(part, c.key)).toBe(c.expected);
    });
  }
});

describe('stringAttr', () => {
  it('present string value -> the string', () => {
    expect(stringAttr(part, 'package')).toBe('Through Hole');
  });
  it('present code-like string -> the string', () => {
    expect(stringAttr(part, 'code')).toBe('0805');
  });
  it('present numeric value -> falls back to rawValue (attribute is present, NOT data-absent)', () => {
    expect(stringAttr(part, 'supply_voltage')).toBe('3.3 V');
  });
  it('absent attribute -> undefined (data-absent)', () => {
    expect(stringAttr(part, 'resistance')).toBeUndefined();
  });
});
