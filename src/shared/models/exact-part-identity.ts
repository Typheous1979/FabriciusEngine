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

/** The names under which one part is exactly addressable: its MPN, and manufacturer + MPN. */
function identityNames(part: Part): string[] {
  return [part.mpn, `${part.manufacturer} ${part.mpn}`];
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
