import { describe, it, expect } from 'vitest';
import { normalizeAttributeValue } from '../src/modules/search/normalize';

describe('normalizeAttributeValue', () => {
  it('parses a supply voltage', () => {
    expect(normalizeAttributeValue('3.3 V')).toEqual({ value: 3.3, unit: 'V' });
  });

  it('normalizes ohms to Ω', () => {
    expect(normalizeAttributeValue('220 Ohms')).toEqual({ value: 220, unit: 'Ω' });
  });

  it('parses a current', () => {
    expect(normalizeAttributeValue('20 mA')).toEqual({ value: 20, unit: 'mA' });
  });

  it('keeps package codes as strings (not numbers)', () => {
    expect(normalizeAttributeValue('0805')).toEqual({ value: '0805', unit: null });
  });

  it('parses a tolerance percentage', () => {
    expect(normalizeAttributeValue('±20%')).toEqual({ value: 20, unit: '%' });
  });

  it('parses booleans', () => {
    expect(normalizeAttributeValue('Yes')).toEqual({ value: true, unit: null });
  });

  it('preserves unrecognized strings', () => {
    expect(normalizeAttributeValue('Compliant')).toEqual({ value: 'Compliant', unit: null });
  });
});
