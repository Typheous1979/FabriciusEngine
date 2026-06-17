// FixtureComponentSearchProvider — deterministic, offline implementation of ComponentSearchProvider.
// Maps synthetic raw fixtures through the normalization layer, demonstrating the real search path
// without any network or credentials (ADR-0006).

import type { ComponentSearchProvider } from './component-search-provider';
import type { Part, ParametricAttribute } from '../../shared/models/part';
import { normalizeAttributeValue } from './normalize';
import { FIXTURE_PARTS, type RawPart } from './fixtures/parts';

const PROVIDER = 'fixture';

function toPart(raw: RawPart): Part {
  const attributes: ParametricAttribute[] = raw.attributes.map((a) => {
    const norm = normalizeAttributeValue(a.rawValue);
    return {
      key: a.key,
      label: a.label,
      rawValue: a.rawValue,
      value: norm.value,
      unit: norm.unit,
      displayValue: a.displayValue ?? a.rawValue,
    };
  });

  const part: Part = {
    mpn: raw.mpn,
    manufacturer: raw.manufacturer,
    description: raw.description,
    category: raw.category,
    provider: PROVIDER,
    providerPartId: raw.providerPartId,
    attributes,
  };
  if (raw.datasheetUrl !== undefined) {
    part.datasheetUrl = raw.datasheetUrl;
  }
  return part;
}

const ALL_PARTS: Part[] = FIXTURE_PARTS.map(toPart);

export class FixtureComponentSearchProvider implements ComponentSearchProvider {
  search(query: string): Promise<Part[]> {
    const q = query.toLowerCase().trim();
    if (q === '') {
      return Promise.resolve([...ALL_PARTS]);
    }
    const matches = ALL_PARTS.filter(
      (p) =>
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.mpn.toLowerCase().includes(q) ||
        p.attributes.some(
          (a) => a.label.toLowerCase().includes(q) || a.rawValue.toLowerCase().includes(q),
        ),
    );
    return Promise.resolve(matches);
  }

  getByMpn(mpn: string): Promise<Part | null> {
    return Promise.resolve(ALL_PARTS.find((p) => p.mpn === mpn) ?? null);
  }
}
