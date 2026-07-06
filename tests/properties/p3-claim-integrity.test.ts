// P3 — Claim integrity (ratified in /PROPERTIES.md, M7 Layer 1, #53). Every surfaced line renders from
// the ratified honesty vocabulary: claim statuses stay inside the satisfied/violated/unknown trichotomy
// (rendered only via CLAIM_STATUS_WORD — an off-vocabulary status would render a literal "undefined"
// today, which is exactly what this catches); no claim, coverage line, or unaccounted-io line carries an
// empty request/reason/scope; and renderArtifactText() never throws on any recommend() output, with the
// honesty headings present exactly when their blocks are non-empty (single-source rule, honesty.ts).

import { describe, it } from 'vitest';
import fc from 'fast-check';
import { arbRequirements, SEED, RUNS } from './arbitraries';
import { TrivialRecommender } from '../../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../../src/modules/search/fixture-provider';
import { renderArtifactText } from '../../src/presentation/render-text';
import {
  CLAIM_STATUS_WORD,
  COVERAGE_HEADING,
  UNACCOUNTED_IO_HEADING,
  UNREPRESENTABLE_HEADING,
} from '../../src/presentation/honesty';

const recommender = new TrivialRecommender();
const provider = new FixtureComponentSearchProvider();
const STATUS_WORDS = new Set(Object.keys(CLAIM_STATUS_WORD));

describe('P3 — Claim integrity: everything surfaced renders from the ratified honesty vocabulary', () => {
  it(
    `holds for ${RUNS} seeded schema-valid Requirements (seed ${SEED})`,
    async () => {
      await fc.assert(
        fc.asyncProperty(arbRequirements, async (req) => {
          const result = await recommender.recommend(req, provider);

          for (const claim of result.claims) {
            if (!STATUS_WORDS.has(claim.status)) {
              throw new Error(`P3 violated: claim status "${claim.status}" is outside the ratified trichotomy`);
            }
            if (claim.verifierId === '' || claim.scope === '') {
              throw new Error(`P3 violated: claim ${claim.verifierId || '(no id)'} carries an empty id/scope`);
            }
          }
          for (const line of result.coverage) {
            if (line.request === '' || line.reason === '') {
              throw new Error('P3 violated: a coverage line carries an empty request/reason');
            }
          }
          for (const line of result.unaccountedIo) {
            if (line.request === '' || line.reason === '') {
              throw new Error('P3 violated: an unaccounted-io line carries an empty request/reason');
            }
          }

          const text = renderArtifactText(result); // any throw fails the property with the shrunk input
          const coverageShown = text.includes(COVERAGE_HEADING);
          if (coverageShown !== result.coverage.length > 0) {
            throw new Error('P3 violated: the coverage heading does not track the coverage block');
          }
          const auditShown = text.includes(UNACCOUNTED_IO_HEADING);
          if (auditShown !== result.unaccountedIo.length > 0) {
            throw new Error('P3 violated: the unaccounted-io heading does not track the audit block');
          }

          // #56 (operator-ruled: P3 binds the unrepresentable lines automatically, NO PROPERTIES.md
          // change): the session-enriched render never throws, and the heading tracks its block. The
          // enrichment values are session state, so the property injects a fixed adversarial pair on top
          // of every generated result — the render must stay total over them.
          const enriched = { ...result, unrepresentable: ['not-a-real-tag'], designNotes: 'adversarial note' };
          const enrichedText = renderArtifactText(enriched);
          if (!enrichedText.includes(UNREPRESENTABLE_HEADING)) {
            throw new Error('P3 violated: the unrepresentable heading does not track its block');
          }
          if (text.includes(UNREPRESENTABLE_HEADING) && result.designNotes === undefined) {
            throw new Error('P3 violated: the unrepresentable heading rendered with nothing to show');
          }
        }),
        { seed: SEED, numRuns: RUNS },
      );
    },
    120000,
  );
});
