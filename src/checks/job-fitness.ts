// job-fitness rule (M2 oracle redesign; widened by #35). Quantifies over ALL requested function tags —
// never over parts, so untagged support parts (resistors, caps, connectors) can never trip it. Per tag:
//   - MCU-intrinsic FOR THE SELECTED FAMILY (MCU_INTRINSIC_TAGS, family-aware): provided by the MCU
//     itself — satisfied, never violated.
//   - unmapped, non-intrinsic (no FUNCTION_ALLOWED_CATEGORIES entry): VIOLATED unconditionally — the
//     parts list cannot fulfill it, and since #35 the oracle agrees with the coverage surface instead of
//     skipping (the old skip made the scored check read "met" beside an omission line).
//   - mapped: the BOM must contain at least one part of an allowed category (EXACT enum lookup via
//     part-category.ts, never fuzzy) — unchanged; scope frozen at category-presence, never "best choice".
// Always-decidable (satisfied | violated, never unknown): the build-time invariant guarantees every
// fixture category is mapped, and both the intrinsic and unmapped branches decide without part data.

import { mk } from './result';
import {
  FUNCTION_ALLOWED_CATEGORIES,
  mcuIntrinsicReason,
  partCategoryOf,
  type PartCategory,
} from '../shared/models/part-category';
import type { Check, CheckResult } from './types';

export const CHECK_JOB_FITNESS = 'job-fitness';

export const jobFitness: Check = (ctx): CheckResult => {
  const tags = ctx.requirements.functions;
  if (tags.length === 0) {
    // Vacuous — only reachable by a direct call: the applicability predicate (rule.ts) excludes
    // functions-less contexts from scored runs.
    return mk(CHECK_JOB_FITNESS, 'satisfied', 'no functions requested');
  }

  // The controlled categories actually present in the BOM.
  const present = new Set<PartCategory>();
  for (const line of ctx.bom.lines) {
    const part = ctx.resolve(line.mpn);
    if (part === undefined) continue;
    const category = partCategoryOf(part);
    if (category !== undefined) present.add(category);
  }

  const family = ctx.requirements.mcu.family;
  const unmet = tags.filter((tag) => {
    if (mcuIntrinsicReason(tag, family) !== undefined) {
      return false; // provided by the selected MCU itself — never violated (#35 carve-out)
    }
    const allowed = FUNCTION_ALLOWED_CATEGORIES[tag];
    if (allowed === undefined) {
      return true; // unmapped, non-intrinsic: nothing in the catalog can fulfill it (#35)
    }
    return !allowed.some((category) => present.has(category));
  });

  if (unmet.length === 0) {
    return mk(
      CHECK_JOB_FITNESS,
      'satisfied',
      'every requested function is covered by a selected part category or provided by the MCU itself',
    );
  }
  // The split detail mirrors the coverage layer's two reasons, so the surfaces agree in verdict AND
  // evidence: unmapped -> "(no category in the catalog)"; mapped-but-partless -> "(no part in its category)".
  const annotated = unmet.map((tag) =>
    FUNCTION_ALLOWED_CATEGORIES[tag] === undefined
      ? `${tag} (no category in the catalog)`
      : `${tag} (no part in its category)`,
  );
  return mk(CHECK_JOB_FITNESS, 'violated', `no part fulfills: ${annotated.join(', ')}`);
};
