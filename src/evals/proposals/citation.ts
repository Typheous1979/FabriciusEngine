// Citation — the grounding reference a loop-drafted rubric assertion MUST carry. The human's only
// judgement is citation-verification: "does the cited page/datasheet, at this locator, actually state
// this claim?" — a reading task, not a circuit-design task (consulting-log: not-an-EE oracle strategy).
// Prefer QUANTITATIVE claims (Ohm's law, Vf/If, operating voltage), which are easiest to verify.
//
// `verified` is the literal `false` here: the LOOP can never mark a citation verified — only a human
// flips it (and they do that as they promote the assertion into the write-locked evals/).

export type CitationSource = 'adafruit' | 'sparkfun' | 'arduino' | 'datasheet';

export interface Citation {
  source: CitationSource;
  title: string; // page / document title
  url: string; // stable URL or datasheet identifier
  locator: string; // section / figure / table / page — WHERE on the source
  claim: string; // the SPECIFIC extractable claim the assertion rests on
  verified: false; // always false in a loop draft; a human flips it on promotion
}

/** A compact, copy-pasteable reference string for the promoted evals/ runtime rubric (JudgeAssertion). */
export function citationRefString(c: Citation): string {
  return `${c.source}:${c.url}#${c.locator}`;
}
