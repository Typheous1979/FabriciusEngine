// job-fitness rule (M2 oracle redesign). For each requested function tag that maps to a discrete part
// category, the BOM must contain at least one part of an allowed category. It QUANTIFIES OVER TAGS
// ONLY — never over parts — so untagged support parts (resistors, caps, connectors) can never trip it.
// Match is an EXACT enum lookup (part-category.ts), never fuzzy. Scope is frozen at category-presence:
// it checks a matching category is PRESENT, never whether the part is the "best" choice.
//
// Always-decidable (satisfied | violated, never unknown): the build-time invariant guarantees every
// fixture category is mapped, so a part never silently fails to contribute. A tag with no allowed-set
// entry (MCU-intrinsic like wifi/ble, or not-yet-in-catalog) is not applicable and is skipped.

import { mk } from './result';
import { FUNCTION_ALLOWED_CATEGORIES, partCategoryOf, type PartCategory } from '../shared/models/part-category';
import type { Check, CheckResult } from './types';

export const CHECK_JOB_FITNESS = 'job-fitness';

export const jobFitness: Check = (ctx): CheckResult => {
  const applicableTags = ctx.requirements.functions.filter(
    (tag) => FUNCTION_ALLOWED_CATEGORIES[tag] !== undefined,
  );
  if (applicableTags.length === 0) {
    return mk(CHECK_JOB_FITNESS, 'satisfied', 'no requested function maps to a discrete part category');
  }

  // The controlled categories actually present in the BOM.
  const present = new Set<PartCategory>();
  for (const line of ctx.bom.lines) {
    const part = ctx.resolve(line.mpn);
    if (part === undefined) continue;
    const category = partCategoryOf(part);
    if (category !== undefined) present.add(category);
  }

  const unmet = applicableTags.filter((tag) => {
    const allowed = FUNCTION_ALLOWED_CATEGORIES[tag] ?? [];
    return !allowed.some((category) => present.has(category));
  });

  return unmet.length === 0
    ? mk(CHECK_JOB_FITNESS, 'satisfied', 'every requested function has a matching part category')
    : mk(CHECK_JOB_FITNESS, 'violated', `no matching part category for: ${unmet.join(', ')}`);
};
