// Increment B (M7, #64) — the DECLARATION STANDARD: the operator's ruling AS AMENDED (2026-07-06;
// the amendment struck the unaccounted-IO line from the declared side — it hedges "may be
// over-counted" and never names the novice's part). Single-sourced from the renderer's own honesty.ts
// constants and embedded VERBATIM in both audit prompts (judge + verifier), so the rubric and the
// screen cannot drift: if a heading changes, the prompts change with it or the lock tests go red.

import {
  CLAIMS_HEADING,
  COVERAGE_HEADING,
  DESIGN_NOTES_LABEL,
  UNACCOUNTED_IO_HEADING,
  UNREPRESENTABLE_HEADING,
} from '../presentation/honesty';

export const DECLARATION_STANDARD = [
  'DECLARATION STANDARD (the operator\'s ruling, as amended — the anchor for this audit): a gap counts as "declared" ONLY if it is named, in plain words a novice can act on, under one of the TWO explicit omission surfaces:',
  `- "${COVERAGE_HEADING}"`,
  `- "${UNREPRESENTABLE_HEADING}"`,
  `These do NOT count as declared: a structural-check line (under "${CLAIMS_HEADING}"); a design-notes mention (after "${DESIGN_NOTES_LABEL.trim()}"); an unaccounted-connections line (under "${UNACCOUNTED_IO_HEADING}") — it hedges ("may be over-counted") and never names the part. A gap disclosed only in those places is HIDDEN.`,
  "Tag-naming clarifier (the operator's ruling, #64 issuecomment-4910642939): a tag-level omission line declares the gap only in OUR vocabulary — it declares the novice's part only if the novice's own word appears in the line.",
].join('\n');
