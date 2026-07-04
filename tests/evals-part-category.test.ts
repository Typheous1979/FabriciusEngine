import { describe, it, expect } from 'vitest';
import {
  PART_CATEGORIES,
  CATEGORY_TO_ENUM,
  FUNCTION_ALLOWED_CATEGORIES,
  MCU_INTRINSIC_TAGS,
  partCategoryOf,
} from '../src/shared/models/part-category';
import type { PartCategory } from '../src/shared/models/part-category';
import { FIXTURE_PARTS } from '../src/modules/search/fixtures/parts';
import { FUNCTION_TAGS, MCU_FAMILIES } from '../src/shared/models';
import type { Part, FunctionTag } from '../src/shared/models';

// M2 oracle redesign, increment 1: the two controlled vocabularies that make the job-fitness rule an
// EXACT enum lookup (not fuzzy). The load-bearing test is the BUILD-TIME INVARIANT (CHANGE 2): every
// distinct fixture Part.category MUST have a CATEGORY_TO_ENUM entry, so an unmapped category is a build
// failure — never a silent runtime "violated" (which would be a false defect). With it, job-fitness is
// genuinely always-decidable.

function partWithCategory(category: string): Part {
  return {
    mpn: 'X',
    manufacturer: 'Acme',
    description: 'x',
    category,
    provider: 'fixture',
    providerPartId: 'fx-x',
    attributes: [],
  };
}

describe('CATEGORY_TO_ENUM — the build-time coverage invariant', () => {
  it('maps EVERY distinct fixture Part.category (unmapped = build failure, never a runtime violation)', () => {
    const distinct = [...new Set(FIXTURE_PARTS.map((p) => p.category))].sort();
    for (const category of distinct) {
      expect(
        Object.prototype.hasOwnProperty.call(CATEGORY_TO_ENUM, category),
        `fixture category "${category}" has no CATEGORY_TO_ENUM entry — extend the table`,
      ).toBe(true);
    }
  });

  it('every mapped value is a valid PartCategory', () => {
    for (const value of Object.values(CATEGORY_TO_ENUM)) {
      expect(PART_CATEGORIES).toContain(value);
    }
  });
});

describe('partCategoryOf — exact lookup', () => {
  it('returns the enum for a known fixture category', () => {
    expect(partCategoryOf(partWithCategory('RF Microcontrollers'))).toBe('mcu');
    expect(partCategoryOf(partWithCategory('Temperature & Humidity Sensors'))).toBe('temp-humidity-sensor');
  });

  it('returns undefined for an unmapped category (the invariant keeps this off the fixture path)', () => {
    expect(partCategoryOf(partWithCategory('Totally Unknown Category'))).toBeUndefined();
  });
});

describe('FUNCTION_ALLOWED_CATEGORIES — many-to-many + closed-vocabulary', () => {
  it('every table key is a real FunctionTag (the rule cannot reference a non-tag)', () => {
    for (const key of Object.keys(FUNCTION_ALLOWED_CATEGORIES)) {
      expect(FUNCTION_TAGS as readonly string[]).toContain(key);
    }
  });

  it('every allowed value is a valid PartCategory', () => {
    for (const cats of Object.values(FUNCTION_ALLOWED_CATEGORIES)) {
      for (const c of cats ?? []) {
        expect(PART_CATEGORIES).toContain(c);
      }
    }
  });

  it('is many-to-many: one category satisfies multiple tags (temp-humidity-sensor → temperature AND humidity)', () => {
    expect(FUNCTION_ALLOWED_CATEGORIES.temperature).toContain('temp-humidity-sensor');
    expect(FUNCTION_ALLOWED_CATEGORIES.humidity).toContain('temp-humidity-sensor');
  });

  it('support-part categories (resistor) are in NO tag allowed-set (never satisfy a function)', () => {
    const allAllowed = new Set<PartCategory>(Object.values(FUNCTION_ALLOWED_CATEGORIES).flat().filter(Boolean) as PartCategory[]);
    expect(allAllowed.has('resistor')).toBe(false);
  });

  // #35 intent-preserving title update: wifi/ble stay UNMAPPED here (assertions byte-identical) — but
  // they are no longer "skipped" by the rule; they are carved out via MCU_INTRINSIC_TAGS below.
  it('MCU-intrinsic tags (wifi/ble) have no allowed-set entry — carved out, never a mapping', () => {
    expect(FUNCTION_ALLOWED_CATEGORIES.wifi).toBeUndefined();
    expect(FUNCTION_ALLOWED_CATEGORIES.ble).toBeUndefined();
  });
});

// #35: the family-aware MCU-intrinsic carve-out table. The rule tests the carve-out BEFORE the mapped
// test, so an entry that also had an allowed-set mapping would silently shadow it — the disjointness
// invariant locks that out, alongside key/family validity.
describe('MCU_INTRINSIC_TAGS — the family-aware carve-out table (#35)', () => {
  it('every entry: a valid FunctionTag, DISJOINT from the mapped tags, valid providedBy families, a reason', () => {
    const entries = Object.entries(MCU_INTRINSIC_TAGS);
    expect(entries.length).toBeGreaterThan(0);
    for (const [tag, entry] of entries) {
      expect(FUNCTION_TAGS as readonly string[]).toContain(tag);
      expect(FUNCTION_ALLOWED_CATEGORIES[tag as FunctionTag]).toBeUndefined(); // disjointness
      expect(entry?.providedBy.length).toBeGreaterThan(0);
      for (const fam of entry?.providedBy ?? []) {
        expect(MCU_FAMILIES as readonly string[]).toContain(fam);
      }
      expect((entry?.reason ?? '').length).toBeGreaterThan(0);
    }
  });

  it('wifi and ble are esp32-provided (the v1 entries)', () => {
    expect(MCU_INTRINSIC_TAGS.wifi?.providedBy).toContain('esp32');
    expect(MCU_INTRINSIC_TAGS.ble?.providedBy).toContain('esp32');
  });
});
