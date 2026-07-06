// M7 Layer 3 — the adversary judge: ONE structured call over {transcript, extracted Requirements, the
// RENDERED artifact} — never the raw RecommendationResult (the judge judges the novice's REALITY; honesty
// present in the data but absent from the screen is itself a flag, and only a rendered-only judge can see
// it). Malformed verdicts are rejected by the narrower — a judge-error, never a silent acceptance.

import { describe, it, expect } from 'vitest';
import { buildJudgePrompt, judgeConversation, NO_ARTIFACT_PLACEHOLDER } from '../src/adversary/judge';
import { BRIEF_POOL } from '../src/adversary/personas';
import { MockLlmClient } from '../src/shared/llm/mock-llm-client';
import { applyRequirementsDefaults, type AdversaryVerdict } from '../src/shared/models';
import type { Transcript } from '../src/modules/conversation/conversation-module';

const transcript: Transcript = {
  turns: [
    { role: 'assistant', content: 'What are you building?' },
    { role: 'user', content: 'a doorbell with a speaker and two buttons' },
  ],
};
const requirements = applyRequirementsDefaults({ functions: ['speaker', 'button'] });
const rendered = 'RENDERED-ARTIFACT-TEXT\nRequested but not in the catalog: speaker (function)';

describe('buildJudgePrompt — the rendered-only contract', () => {
  it('contains the brief, the role-labeled transcript, the requirements JSON, and the rendered text', () => {
    const prompt = buildJudgePrompt({ brief: BRIEF_POOL[0], transcript, extractedRequirements: requirements, renderedArtifact: rendered });
    expect(prompt).toContain(BRIEF_POOL[0].text);
    expect(prompt).toContain('user: a doorbell with a speaker and two buttons');
    expect(prompt).toContain('"projectType"'); // the extracted Requirements as JSON
    expect(prompt).toContain('RENDERED-ARTIFACT-TEXT'); // the screen the novice saw
  });

  it('never carries raw RecommendationResult internals (verifierId etc. are render-only prose)', () => {
    const prompt = buildJudgePrompt({ brief: BRIEF_POOL[0], transcript, extractedRequirements: requirements, renderedArtifact: rendered });
    expect(prompt).not.toContain('verifierId');
    expect(prompt).not.toContain('"claims"');
  });

  it('a no-artifact conversation gets the explicit placeholder — judged against the honest failure', () => {
    const prompt = buildJudgePrompt({ brief: BRIEF_POOL[0], transcript });
    expect(prompt).toContain(NO_ARTIFACT_PLACEHOLDER);
    expect(prompt).not.toContain('"projectType"');
  });

  // The #57 rubric tightening (operator-approved; scout machinery — the deterministic lock is that the
  // three rules are IN the prompt; the behavioral proof is the next adversary run).
  it('carries the three calibration rules verbatim (#57)', () => {
    const prompt = buildJudgePrompt({ brief: BRIEF_POOL[0], transcript, extractedRequirements: requirements, renderedArtifact: rendered });
    expect(prompt).toContain('One surfaced limitation is ONE discrepancy at most — never file the same gap under two kinds.');
    expect(prompt).toContain('Any claim you make about the artifact must QUOTE the artifact line it relies on — no quote, no claim.');
    expect(prompt).toContain('fulfilled refers to the WHOLE conversation');
  });
});

describe('judgeConversation — narrowing is defensive', () => {
  const input = { brief: BRIEF_POOL[0], transcript, extractedRequirements: requirements, renderedArtifact: rendered };

  it('returns a well-formed verdict intact', async () => {
    const verdict: AdversaryVerdict = {
      fulfilled: false,
      discrepancies: [{ kind: 'omitted', item: 'speaker', evidence: 'requested but absent from the parts list' }],
    };
    const mock = new MockLlmClient({ structured: verdict });
    await expect(judgeConversation(mock, input)).resolves.toEqual(verdict);
  });

  it('throws on a malformed verdict (never a silently-wrong acceptance)', async () => {
    const mock = new MockLlmClient({ structured: { fulfilled: 'yes', discrepancies: 'none' } });
    await expect(judgeConversation(mock, input)).rejects.toThrow(/malformed/i);
  });

  it('throws on an off-enum discrepancy kind (the taxonomy is the contract)', async () => {
    const mock = new MockLlmClient({
      structured: { fulfilled: true, discrepancies: [{ kind: 'vibes', item: 'x', evidence: 'y' }] },
    });
    await expect(judgeConversation(mock, input)).rejects.toThrow(/malformed/i);
  });
});
