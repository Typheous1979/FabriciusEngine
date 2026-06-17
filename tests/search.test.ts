import { describe, it, expect } from 'vitest';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';

const provider = new FixtureComponentSearchProvider();

describe('FixtureComponentSearchProvider', () => {
  it('returns a typed Part[] for a query', async () => {
    const parts = await provider.search('temperature');
    expect(parts.length).toBeGreaterThan(0);
    for (const p of parts) {
      expect(typeof p.mpn).toBe('string');
      expect(p.provider).toBe('fixture');
      expect(Array.isArray(p.attributes)).toBe(true);
    }
  });

  it('exposes a normalized supply voltage from the attribute list', async () => {
    const parts = await provider.search('3.3 V');
    const withSupply = parts.find((p) => p.attributes.some((a) => a.key === 'supply_voltage'));
    expect(withSupply).toBeDefined();
    const attr = withSupply?.attributes.find((a) => a.key === 'supply_voltage');
    expect(attr?.value).toBe(3.3);
    expect(attr?.unit).toBe('V');
  });

  it('getByMpn returns null for an unknown part', async () => {
    expect(await provider.getByMpn('NOPE-404')).toBeNull();
  });
});
