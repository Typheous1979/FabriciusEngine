// P2 — Oracle safety (ratified in /PROPERTIES.md, M7 Layer 1, #53). recommend() never throws on any
// schema-valid Requirements: it resolves, and the emitted BOM and netlist are schema-valid artifacts.
// Generator sanity is asserted here too — every generated input must pass validateRequirements, so
// generator drift goes red instead of silently narrowing the covered space.
//
// SCOPE (operator-ratified): this property covers recommend() -> checks. The eval runner's scenario
// plumbing (runScenario, loaders — file-fed, operator-authored inputs) is OUT of generated reach and is
// deliberately not exercised here.

import { describe, it } from 'vitest';
import fc from 'fast-check';
import { arbRequirements, SEED, RUNS } from './arbitraries';
import { TrivialRecommender } from '../../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../../src/modules/search/fixture-provider';
import { validateRequirements, validateBom, validateNetlist } from '../../src/shared/models';

const recommender = new TrivialRecommender();
const provider = new FixtureComponentSearchProvider();

describe('P2 — Oracle safety: recommend() resolves with schema-valid artifacts on any schema-valid input', () => {
  it(
    `holds for ${RUNS} seeded schema-valid Requirements (seed ${SEED})`,
    async () => {
      await fc.assert(
        fc.asyncProperty(arbRequirements, async (req) => {
          const validity = validateRequirements(req);
          if (!validity.valid) {
            throw new Error(`generator drift: produced a schema-INVALID input: ${validity.errors.join('; ')}`);
          }
          // Any rejection here fails the property — fast-check prints the shrunk minimal input.
          const result = await recommender.recommend(req, provider);
          const bomValidity = validateBom(result.bom);
          if (!bomValidity.valid) {
            throw new Error(`P2 violated: emitted BOM is schema-invalid: ${bomValidity.errors.join('; ')}`);
          }
          const netlistValidity = validateNetlist(result.netlist);
          if (!netlistValidity.valid) {
            throw new Error(`P2 violated: emitted netlist is schema-invalid: ${netlistValidity.errors.join('; ')}`);
          }
        }),
        { seed: SEED, numRuns: RUNS },
      );
    },
    120000,
  );
});
