// M4/M5 increment 2: the recommender selects via the controlled PartCategory vocabulary
// (FUNCTION_ALLOWED_CATEGORIES -> provider.searchByCategory), retiring the free-text FUNCTION_QUERIES.
// Selection-only — wiring is unchanged; oled/button/relay fixtures + the wiring registry are later.

import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import type { ComponentSearchProvider } from '../src/modules/search/component-search-provider';
import { resolveExactPart } from '../src/shared/models/exact-part-identity';
import { applyRequirementsDefaults, type Requirements } from '../src/shared/models/requirements';
import {
  partCategoryOf,
  FUNCTION_ALLOWED_CATEGORIES,
  type PartCategory,
} from '../src/shared/models/part-category';
import type { Part } from '../src/shared/models/part';

const ESP32 = { mcu: { family: 'esp32' as const }, supply: { railVolts: 3.3, source: 'usb' as const } };

async function selection(req: Requirements, provider: ComponentSearchProvider = new FixtureComponentSearchProvider()) {
  const { bom } = await new TrivialRecommender().recommend(req, provider);
  const mpns = bom.lines.map((l) => l.mpn);
  const categories = new Set<PartCategory>();
  for (const line of bom.lines) {
    const part = await provider.getByMpn(line.mpn);
    const cat = part ? partCategoryOf(part) : undefined;
    if (cat) categories.add(cat);
  }
  return { mpns, categories };
}

describe('catalog-driven selection — per-tag category resolution', () => {
  it('temperature resolves to a part in an allowed category (temperature-sensor: DS18B20)', async () => {
    const { mpns, categories } = await selection(applyRequirementsDefaults({ ...ESP32, functions: ['temperature'] }));
    expect(mpns).toContain('DS18B20');
    // the selected sensor's category is one FUNCTION_ALLOWED_CATEGORIES.temperature permits
    expect(FUNCTION_ALLOWED_CATEGORIES.temperature).toContain('temperature-sensor');
    expect(categories.has('temperature-sensor')).toBe(true);
  });

  it('humidity resolves to a temp-humidity part (DHT22) in an allowed category', async () => {
    const { mpns, categories } = await selection(applyRequirementsDefaults({ ...ESP32, functions: ['humidity'] }));
    expect(mpns).toContain('DHT22');
    expect(FUNCTION_ALLOWED_CATEGORIES.humidity).toContain('temp-humidity-sensor');
    expect(categories.has('temp-humidity-sensor')).toBe(true);
  });

  it('display-led resolves to an LED (WP7113ID) + a resistor', async () => {
    const { mpns, categories } = await selection(applyRequirementsDefaults({ ...ESP32, functions: ['display-led'] }));
    expect(mpns).toContain('WP7113ID');
    expect(mpns).toContain('CF14JT220R');
    expect(categories.has('led')).toBe(true);
  });
});

describe('catalog-driven selection — many-to-many', () => {
  it('a multi-category tag resolves (temperature tries temperature-sensor first, then temp-humidity-sensor)', async () => {
    expect(FUNCTION_ALLOWED_CATEGORIES.temperature).toEqual(['temperature-sensor', 'temp-humidity-sensor']);
    // both categories present in the catalog; the first (temperature-sensor -> DS18B20) wins
    const { mpns } = await selection(applyRequirementsDefaults({ ...ESP32, functions: ['temperature'] }));
    expect(mpns).toContain('DS18B20');
    expect(mpns).not.toContain('DHT22'); // not the temp+humidity part, since temperature-sensor matched first
  });

  it('a multi-tag part is not double-selected (seen-set dedupe preserved)', async () => {
    // A catalog whose ONLY sensor is the temp+humidity DHT22: temperature AND humidity both resolve to
    // it (via the temp-humidity-sensor category) — it must be selected ONCE, not twice.
    const dht22: Part = {
      mpn: 'DHT22', manufacturer: 'Aosong', description: 'temp+humidity', category: 'Temperature & Humidity Sensors',
      provider: 'fixture', providerPartId: 'fx-dht22', attributes: [],
    };
    const onlyDht22: ComponentSearchProvider = {
      search: () => Promise.resolve([dht22]),
      getByMpn: (mpn) => Promise.resolve(mpn === 'DHT22' ? dht22 : null),
      resolveExact: (name) => Promise.resolve(resolveExactPart(name, [dht22]) ?? null),
      searchByCategory: (cat) => Promise.resolve(partCategoryOf(dht22) === cat ? [dht22] : []),
    };
    const { mpns } = await selection(
      applyRequirementsDefaults({ ...ESP32, functions: ['temperature', 'humidity'] }),
      onlyDht22,
    );
    expect(mpns.filter((m) => m === 'DHT22')).toHaveLength(1); // covers both tags, selected once
  });
});

describe('catalog-driven selection — unmapped tag + retired constant', () => {
  it('a tag with no FUNCTION_ALLOWED_CATEGORIES entry is skipped (wifi is MCU-intrinsic)', async () => {
    expect(FUNCTION_ALLOWED_CATEGORIES.wifi).toBeUndefined();
    const { mpns } = await selection(applyRequirementsDefaults({ ...ESP32, functions: ['wifi'] }));
    // only the MCU is selected; no functional part for the unmapped 'wifi' tag
    expect(mpns).toEqual(['ESP32-WROOM-32']);
  });

  it('FUNCTION_QUERIES is fully retired from the recommender (no const, no lookup)', () => {
    const src = readFileSync(new URL('../src/modules/recommend/trivial-recommender.ts', import.meta.url), 'utf8');
    expect(src).not.toContain('const FUNCTION_QUERIES');
    expect(src).not.toContain('FUNCTION_QUERIES[');
  });
});
