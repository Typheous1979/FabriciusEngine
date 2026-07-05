// P1 — Conservation (ratified in /PROPERTIES.md, M7 Layer 1, #53). Nothing requested is ever silently
// absent: every requested function tag, the requested microcontroller (family AND named part), and every
// nonzero audited io count must land in the BOM, be surfaced (coverage / unaccountedIo), or be documented
// exempt (MCU-intrinsic-for-the-family; uart intrinsic; i2c's own rule). This is the permanent gate over
// the silent-omission bug class (#42's blind spot, #52's mcu.part holes — one-at-a-time live discoveries
// converted into an any-input invariant).
//
// SCOPE — the io clause consults the same shared vocabulary tables the audit composes over
// (FUNCTION_ALLOWED_CATEGORIES × CATEGORY_IO_CONSUMPTION): it is a PLUMBING-conservation property (the
// audit ran and nothing was dropped or unthreaded); the audit's arithmetic is owned by its deterministic
// unit tests. It is attribution-blind by design (zero-vs-nonzero) — cross-tag count absorption is #50's
// open decision, NOT a P1 violation (so ratified in PROPERTIES.md).

import { describe, it } from 'vitest';
import fc from 'fast-check';
import { arbRequirements, SEED, RUNS } from './arbitraries';
import { TrivialRecommender } from '../../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../../src/modules/search/fixture-provider';
import { AUDITED_IO_FIELDS, CATEGORY_IO_CONSUMPTION } from '../../src/shared/models';
import type { FunctionTag } from '../../src/shared/models';
import {
  FUNCTION_ALLOWED_CATEGORIES,
  mcuIntrinsicReason,
  partCategoryOf,
  type PartCategory,
} from '../../src/shared/models/part-category';

const recommender = new TrivialRecommender();
const provider = new FixtureComponentSearchProvider();

describe('P1 — Conservation: fulfilled, surfaced, or documented-exempt — never silently absent', () => {
  it(
    `holds for ${RUNS} seeded schema-valid Requirements (seed ${SEED})`,
    async () => {
      await fc.assert(
        fc.asyncProperty(arbRequirements, async (req) => {
          const result = await recommender.recommend(req, provider);

          // Resolve the BOM back to controlled categories (zero-vs-nonzero: presence, not arithmetic).
          const bomMpns = new Set(result.bom.lines.map((l) => l.mpn));
          const bomCategories = new Set<PartCategory>();
          for (const mpn of bomMpns) {
            const part = await provider.getByMpn(mpn);
            const category = part ? partCategoryOf(part) : undefined;
            if (category) {
              bomCategories.add(category);
            }
          }

          // Clause 1 — functions: fulfilled ∨ coverage line ∨ MCU-intrinsic-for-the-family.
          for (const fn of req.functions) {
            const fulfilled = (FUNCTION_ALLOWED_CATEGORIES[fn] ?? []).some((c) => bomCategories.has(c));
            const surfaced = result.coverage.some((c) => c.request === `${fn} (function)`);
            const intrinsic = mcuIntrinsicReason(fn, req.mcu.family) !== undefined;
            if (!fulfilled && !surfaced && !intrinsic) {
              throw new Error(`P1 violated: function "${fn}" is silently absent (neither BOM nor coverage nor intrinsic)`);
            }
          }

          // Clause 2 — the microcontroller: a requested MCU (family ≠ none, or a NAMED part) resolves in
          // the BOM or is surfaced; a named part with no exact BOM match must have its own line even when
          // a family-level alternative was selected (#52 H1/H2).
          if (req.mcu.family !== 'none' || req.mcu.part !== undefined) {
            const inBom = result.bom.lines.some((l) => l.role === 'microcontroller');
            const surfaced = result.coverage.some((c) => c.request.startsWith('microcontroller'));
            if (!inBom && !surfaced) {
              throw new Error('P1 violated: the requested microcontroller is silently absent');
            }
          }
          if (req.mcu.part !== undefined && !bomMpns.has(req.mcu.part)) {
            const named = result.coverage.some((c) => c.request === `microcontroller part ${req.mcu.part}`);
            if (!named) {
              throw new Error(`P1 violated: named mcu.part "${req.mcu.part}" is silently absent or silently substituted`);
            }
          }

          // Clause 3 — audited io: accounted ∨ surfaced ∨ folded (composed over the same shared tables).
          for (const field of AUDITED_IO_FIELDS) {
            if (req.io[field] <= 0) {
              continue;
            }
            const accounted = [...bomCategories].some((c) => (CATEGORY_IO_CONSUMPTION[c]?.[field] ?? 0) > 0);
            const surfaced = result.unaccountedIo.some((u) => u.field === field);
            const folded = result.coverage.some((c) => {
              const m = /^(.+) \(function\)$/.exec(c.request);
              if (m === null) {
                return false;
              }
              const tag = m[1] as FunctionTag;
              return (FUNCTION_ALLOWED_CATEGORIES[tag] ?? []).some(
                (cat) => (CATEGORY_IO_CONSUMPTION[cat]?.[field] ?? 0) > 0,
              );
            });
            if (!accounted && !surfaced && !folded) {
              throw new Error(`P1 violated: io.${field}=${req.io[field]} is silently absent (unaccounted, unsurfaced, unfolded)`);
            }
          }
        }),
        { seed: SEED, numRuns: RUNS },
      );
    },
    120000,
  );
});
