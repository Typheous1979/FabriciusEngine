// The ONE shared deterministic exact-part resolver (operator live review of PR #90): a person names
// a part the way people speak — "Traco Power TSR 1-2433", quoted, oddly spaced, or with an en dash —
// and the raw `mpn === query` lookup can never hit it. Resolution here is IDENTITY resolution only:
//
//   - safe normalization: surrounding quotes, case, repeated whitespace, ordinary dash variants,
//     and an exact manufacturer prefix;
//   - NO fuzzy matching, NO category-based substitution, NO electrical inference from free text —
//     a query either names exactly one catalog part or it stays unresolved;
//   - ambiguous or non-unique matches remain unresolved (fail closed, like everything power-shaped);
//   - every electrical attribute continues to come ONLY from the resolved catalog entry.

import type { Part } from './part';

/** Quote characters stripped ONLY from the ends (ASCII + typographic). */
const QUOTES = /^["'‘’“”]+|["'‘’“”]+$/g;
/** Dash variants folded to the ordinary hyphen: en/em/figure/minus/non-breaking hyphen. */
const DASHES = /[‐‑‒–—−]/g;

/** Lowercased canonical form: quotes stripped, dashes unified, whitespace collapsed. */
export function normalizePartName(raw: string): string {
  return raw
    .trim()
    .replace(QUOTES, '')
    .replace(DASHES, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** The separator-insensitive form ("TSR-1-2433" ≡ "TSR 1-2433"): normalized, then spaces and
 *  hyphens removed. Matching on this form still requires the FULL identity — it is a spelling
 *  variant, not a search. */
function compactPartName(raw: string): string {
  return normalizePartName(raw).replace(/[\s-]/g, '');
}

/**
 * Catalog-owned manufacturer aliases (operator Test A recheck of PR #91: "TI TPA711" must resolve):
 * a FINITE exact table, alias → the canonical manufacturer string the fixtures use. An alias is one
 * more exact spelling of the manufacturer-prefixed identity — never a fuzzy match, never
 * cross-manufacturer, and resolution below still requires uniqueness (an alias-created collision
 * stays unresolved). Grow this only with names people genuinely use for a manufacturer already in
 * the catalog.
 */
export const MANUFACTURER_ALIASES: Readonly<Record<string, string>> = {
  TI: 'Texas Instruments',
  // Operator manual review of PR #95: "Traco TSR 1-2433" is how people write it (and how the
  // interviewer echoes it), but the catalog manufacturer is "Traco Power" — so the exact part
  // silently failed to resolve and a fully modeled Ready path was blocked.
  Traco: 'Traco Power',
};

/** The names under which one part is exactly addressable: its MPN, manufacturer + MPN, and each
 *  catalog-owned alias of ITS OWN manufacturer + MPN. */
function identityNames(part: Part): string[] {
  const names = [part.mpn, `${part.manufacturer} ${part.mpn}`];
  for (const [alias, canonical] of Object.entries(MANUFACTURER_ALIASES)) {
    if (normalizePartName(canonical) === normalizePartName(part.manufacturer)) {
      names.push(`${alias} ${part.mpn}`);
    }
  }
  return names;
}

/** True when `query` is an exact identity of THIS part (either tier). */
export function isExactPartMatch(query: string, part: Part): boolean {
  const n = normalizePartName(query);
  if (n === '') return false;
  if (identityNames(part).some((id) => normalizePartName(id) === n)) return true;
  const c = compactPartName(query);
  return identityNames(part).some((id) => compactPartName(id) === c);
}

/**
 * Resolve `query` to the UNIQUE catalog part it exactly names, or undefined. Two tiers, each
 * requiring uniqueness on its own:
 *   1. exact normalized equality (mpn, or manufacturer + mpn);
 *   2. separator-insensitive equality — the dash/space spelling variant.
 * More than one candidate at the deciding tier = ambiguous = unresolved. Never a substring, prefix,
 * or similarity match.
 */
export function resolveExactPart(query: string, parts: readonly Part[]): Part | undefined {
  const n = normalizePartName(query);
  if (n === '') return undefined;
  const exact = parts.filter((p) => identityNames(p).some((id) => normalizePartName(id) === n));
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return undefined;
  const c = compactPartName(query);
  const compact = parts.filter((p) => identityNames(p).some((id) => compactPartName(id) === c));
  return compact.length === 1 ? compact[0] : undefined;
}
