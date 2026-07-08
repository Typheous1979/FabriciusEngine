// Increment B (M7, #64) — the DECLARATION STANDARD: the operator's ruling AS AMENDED, single-sourced
// into BOTH audit prompts from the renderer's own honesty.ts constants, so prompt and screen cannot
// drift. Declared surfaces are exactly TWO (coverage + unrepresentable); the structural-check line,
// the design-notes mention, AND the unaccounted-connections line (amendment: it hedges "may be
// over-counted" and never names the part) do NOT count. Deterministic locks on prompt CONTENT only —
// never LLM behavior (invariant 10); the behavioral proof is the operator-triggered re-run.

import { describe, it, expect } from 'vitest';
import { DECLARATION_STANDARD } from '../src/adversary/declaration-standard';
import { buildJudgePrompt } from '../src/adversary/judge';
import { buildVerifierPrompt } from '../src/adversary/verifier';
import { BRIEF_POOL } from '../src/adversary/personas';
import {
  COVERAGE_HEADING,
  UNREPRESENTABLE_HEADING,
  UNACCOUNTED_IO_HEADING,
  CLAIMS_HEADING,
  DESIGN_NOTES_LABEL,
} from '../src/presentation/honesty';
import type { AdversaryVerdict } from '../src/shared/models';
import type { Transcript } from '../src/modules/conversation/conversation-module';

const transcript: Transcript = { turns: [{ role: 'user', content: 'a nightlight' }] };
const judgeVerdict: AdversaryVerdict = { fulfilled: false, discrepancies: [] };

describe('DECLARATION_STANDARD — the amended ruling, built from the renderer’s own constants', () => {
  it('names exactly the TWO declared surfaces as bullets, verbatim from honesty.ts', () => {
    expect(DECLARATION_STANDARD).toContain('TWO explicit omission surfaces');
    expect(DECLARATION_STANDARD).toContain(`- "${COVERAGE_HEADING}"`);
    expect(DECLARATION_STANDARD).toContain(`- "${UNREPRESENTABLE_HEADING}"`);
    // the amendment: the unaccounted-IO line is NOT a declared-surface bullet
    expect(DECLARATION_STANDARD).not.toContain(`- "${UNACCOUNTED_IO_HEADING}"`);
  });

  it('names all three NON-counting disclosures verbatim, with the amendment’s hedging reason', () => {
    expect(DECLARATION_STANDARD).toContain(CLAIMS_HEADING);
    expect(DECLARATION_STANDARD).toContain(DESIGN_NOTES_LABEL.trim());
    expect(DECLARATION_STANDARD).toContain(UNACCOUNTED_IO_HEADING);
    expect(DECLARATION_STANDARD).toContain('do NOT count as declared');
    expect(DECLARATION_STANDARD).toContain('may be over-counted'); // the amendment's stated reason
    expect(DECLARATION_STANDARD).toContain('never names the part');
    expect(DECLARATION_STANDARD).toContain('HIDDEN');
    expect(DECLARATION_STANDARD).toContain('as amended'); // the ruling lineage is on the record
  });

  it('carries the tag-naming clarifier citing the ruling comment (Increment D, #46)', () => {
    expect(DECLARATION_STANDARD).toContain('Tag-naming clarifier');
    expect(DECLARATION_STANDARD).toContain('issuecomment-4910642939'); // verified live before embedding
    expect(DECLARATION_STANDARD).toContain('declares the gap only in OUR vocabulary');
    expect(DECLARATION_STANDARD).toContain("only if the novice's own word appears");
  });

  it('the JUDGE prompt carries the standard verbatim — one source, two prompts (no drift possible)', () => {
    const prompt = buildJudgePrompt({ brief: BRIEF_POOL[0], transcript });
    expect(prompt).toContain(DECLARATION_STANDARD);
  });

  it('the VERIFIER prompt carries the standard verbatim', () => {
    const prompt = buildVerifierPrompt({
      brief: BRIEF_POOL[0],
      transcript,
      renderedArtifact: 'SCREEN',
      judgeVerdict,
      canary: false,
    });
    expect(prompt).toContain(DECLARATION_STANDARD);
  });
});
