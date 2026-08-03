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

/**
 * Heading over the coverage block — requested capabilities the catalog could not represent. These were
 * OMITTED, never silently substituted. A representability statement, deliberately separate from the
 * structural checks (it is not a verification verdict).
 */
export const COVERAGE_HEADING = 'Requested but not in the catalog (omitted, not substituted):';

/**
 * Heading over the unaccounted-io block (#42 Part 2a) — declared io counts nothing selected accounts
 * for: the backstop for requirements that arrive ONLY as counts and so bypass the tag-keyed coverage
 * walk. Deliberately its OWN heading: these are extraction-DECLARED counts, never asserted as truth
 * (#24), so they must not render under the coverage block's "Requested" framing. A surfacing, not a
 * verification verdict.
 */
export const UNACCOUNTED_IO_HEADING = 'Declared connections nothing in this list uses:';

/**
 * Note shown when a multi-unit part is rendered as an honest aggregate — the BOM line shows the requested
 * ×N, but the wiring and support parts are shown for ONE representative unit (v1 does not synthesise
 * per-unit topology). Unmissable, sourced here so the terminal and the screen say the same thing.
 */
export const MULTI_UNIT_NOTE =
  'Quantities are as requested; wiring and support parts are shown for one representative of each multi-unit part.';

/**
 * Heading over the in-conversation honesty block (#56) — parts the conversation discussed that could not
 * be represented as function tags: the recovery path's failed extraction values (mechanical) and the
 * extraction's own notes (prose). Before this block existed, that honesty lived only in the conversation
 * and the deliverable silently omitted it (the adversary's conv-1/2/9 finding). A representability
 * statement like the coverage heading — never a verification verdict.
 */
export const UNREPRESENTABLE_HEADING = 'Discussed but not representable as parts:';

/** Suffix on each unrepresentable value line — names where the verbatim record lives. */
export const UNREPRESENTABLE_SUFFIX = ' (recorded in the design notes)';

/** Label for the verbatim design-notes line rendered inside the unrepresentable block. */
export const DESIGN_NOTES_LABEL = 'Design notes: ';

/**
 * Heading over the withheld-power-connections block (#22, fail-closed power safety). A DISTINCT
 * novice-visible section: these power ties were NOT generated because the endpoints' voltage domains are
 * incompatible (violated) or the deciding voltage data is absent (unknown). A representability / honesty
 * surfacing like the coverage heading — NOT a verification verdict, and deliberately free of
 * "safe" / "validated" / "electrically correct" language (which a hobbyist reads as endorsement).
 */
export const POWER_WITHHELD_HEADING = 'Power connections not generated';

/** Heading over the what-was-not-checked block (Phase 1 UX Foundation) — the honest ceiling, named. */
export const NOT_CHECKED_HEADING = 'What was not checked';

/**
 * The ADR-0013 §10 ceiling stated plainly for the hobbyist: what NO check in this output examined.
 * Rendered so "the checks are green" can never be read as more than it means. This names the bound —
 * it is not a disclaimer replacement; the standing unverified-suggestion line still accompanies wiring.
 */
/** Power-source hardware (#68 slice 1): a SATISFIED chain is a VOLTAGE claim only — say so. */
export const POWER_CHAIN_VOLTAGE_ONLY_NOTE =
  'Power path checked for voltage compatibility only — current draw, regulator thermal behavior, and battery life are not checked.';

/** Heading over the audio-output block (#68/#85 slice 2) — rendered only on audio-engaged designs. */
export const AUDIO_HEADING = 'Audio output';

/**
 * The audio CAPABILITY BOUNDARY (#68/#85 slice 2), stated with every audio-engaged design: a speaker
 * plus an amplifier is a TONE path, nothing more. Music, voice, and recorded-audio playback need
 * storage, decoding, and signal-generation hardware this design does not represent — the presence of
 * audio hardware must never let such a request read as fulfilled.
 */
export const AUDIO_CAPABILITY_NOTE =
  'Audio capability: simple beeps, tones, and alarm sounds generated by the controller only — not music, voice, or recorded-audio (MP3/WAV) playback, which need storage and decoding hardware this design does not include.';

/** The audio not-checked ceiling (#68/#85 slice 2): what NO audio check examined — named plainly so
 *  a satisfied audio chain can never be read as more than catalog voltage/impedance/rated-power
 *  compatibility. */
export const AUDIO_NOT_CHECKED_NOTE =
  'Audio path checked for catalog voltage, impedance, and rated-power compatibility only — actual loudness, audio fidelity, enclosure acoustics, current draw, regulator thermal capacity, and battery life are not checked.';

export const NOT_CHECKED_NOTE =
  'Not checked in this suggestion: electrical correctness and safety, current draw and power sufficiency, ' +
  'whether each part actually fits your purpose beyond its category, signal-level compatibility, and cost. ' +
  'The checks above are structural only.';
