// Typed, sparsity-safe accessors over a Part's sparse attribute list (ADR-0006). Distributor data is
// a sparse list of unit-bearing strings, normalized into ParametricAttribute (typed value + unit).
// These accessors give the eval checks typed reads where the spec exists, and `undefined` where it
// does NOT. The load-bearing contract: `undefined === data-absent`, which the check layer maps to
// `unknown` (never silently passed). A present-but-conflicting value is returned as a real typed
// value here; deciding satisfied vs. violated is the check's job, not the accessor's.
//
// ARCHITECTURE.md names `numericAttr` as the typed-access helper; this module is its implementation.

import type { Part, ParametricAttribute } from '../../shared/models/part';

/** Find an attribute by its normalized key slug (case-insensitive). `undefined` = absent. */
export function findAttribute(part: Part, key: string): ParametricAttribute | undefined {
  const want = key.toLowerCase();
  return part.attributes.find((a) => a.key.toLowerCase() === want);
}

/**
 * Numeric value of an attribute, or `undefined` if the attribute is absent OR its normalized value
 * is not a number (e.g. a code-like or textual spec). Sparsity is first-class: `undefined` here
 * means the check has no number to compare and should return `unknown`.
 */
export function numericAttr(part: Part, key: string): number | undefined {
  const attr = findAttribute(part, key);
  if (attr === undefined) {
    return undefined;
  }
  return typeof attr.value === 'number' ? attr.value : undefined;
}

/**
 * Boolean value of an attribute, or `undefined` if absent or not normalized to a boolean
 * (the normalizer maps "yes"/"true" -> true, "no"/"false" -> false).
 */
export function boolAttr(part: Part, key: string): boolean | undefined {
  const attr = findAttribute(part, key);
  if (attr === undefined) {
    return undefined;
  }
  return typeof attr.value === 'boolean' ? attr.value : undefined;
}

/**
 * Textual value of an attribute. Returns the normalized string when the value is a string; when the
 * attribute exists but normalized to a number/boolean, falls back to its `rawValue` so callers still
 * get the textual form. Returns `undefined` ONLY when the attribute is absent — a present attribute
 * is never data-absent, so this never reports `undefined` for an existing spec.
 */
export function stringAttr(part: Part, key: string): string | undefined {
  const attr = findAttribute(part, key);
  if (attr === undefined) {
    return undefined;
  }
  return typeof attr.value === 'string' ? attr.value : attr.rawValue;
}
