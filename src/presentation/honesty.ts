// Single source of truth for the ADR-0014 tier-labeled honesty phrasing, shared by the React artifact
// view (src/web/artifact-view.tsx) and the plain-text renderer (./render-text.ts) — and the CLI / web
// shells that consume them. A claim verdict is ALWAYS one of these plain words: never a bare checkmark,
// "passed", or "validated", which a hobbyist reads as endorsement of a circuit that was NOT electrically
// checked. v1 carries the single 'structural' tier; the wording names that ceiling. One source of truth
// is the point — so the terminal and the screen cannot drift apart on what a verdict means.

import type { ValidationClaim } from '../modules/recommend/recommender';

/**
 * Status word per ADR-0014. "met" = this one structural condition holds (NOT "passed", which reads as
 * endorsement/completeness); "not met" = a structural condition that did not hold (NOT "failed", which
 * over-alarms without context); "not determined" = the catalog lacked the data to decide.
 */
export const CLAIM_STATUS_WORD: Record<ValidationClaim['status'], string> = {
  satisfied: 'met',
  violated: 'not met',
  unknown: 'not determined',
};

/** The verification-tier label shown on every claim (v1 has the single `structural` tier). */
export const STRUCTURAL_TIER_LABEL = 'Structural';

/** Heading over the claims block — names the structural ceiling, not a safety review. */
export const CLAIMS_HEADING = 'Structural wiring checks (not a safety review)';

/** Caveat rendered under the heading. */
export const CLAIMS_DISCLAIMER =
  'These are structural checks only — not an electrical-correctness or safety check.';

/** The standing unverified-suggestion line that always accompanies the wiring (never dropped). */
export const UNVERIFIED_SUGGESTION = 'Unverified suggestion — not an electrically-checked schematic.';
