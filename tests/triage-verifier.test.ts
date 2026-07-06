// M7 Layer 4 — the verifier pass: the mechanized triage. A second structured call per FLAGGED
// conversation that AUDITS the judge's verdict (ratified: the verdict is an input — the verifier never
// re-judges blind). Its rubric encodes the two calibration nights; a malformed TriageVerdict throws
// (recorded by the caller as triageError, never a crash). Canary framing appears ONLY on the sampled
// fulfilled:true conversation, and canary disagreement is calibration signal only — never proposals
// (locked in the queue tests).

import { describe, it, expect } from 'vitest';
import { buildVerifierPrompt, verifyConversation } from '../src/adversary/verifier';
import { BRIEF_POOL } from '../src/adversary/personas';
import { MockLlmClient } from '../src/shared/llm/mock-llm-client';
import { isTriageVerdict, type AdversaryVerdict, type TriageVerdict } from '../src/shared/models';
import type { Transcript } from '../src/modules/conversation/conversation-module';

const transcript: Transcript = {
  turns: [
    { role: 'assistant', content: 'What are you building?' },
    { role: 'user', content: 'a door alarm with a reed switch' },
  ],
};
const judgeVerdict: AdversaryVerdict = {
  fulfilled: false,
  discrepancies: [{ kind: 'substituted', item: 'reed switch', evidence: 'a pushbutton appears instead' }],
};
const input = { brief: BRIEF_POOL[0], transcript, renderedArtifact: 'THE-SCREEN', judgeVerdict, canary: false };

describe('buildVerifierPrompt — audits the verdict, never re-judges blind', () => {
  it('embeds the transcript, the artifact, AND the judge verdict as JSON (ratified input)', () => {
    const prompt = buildVerifierPrompt(input);
    expect(prompt).toContain('user: a door alarm with a reed switch');
    expect(prompt).toContain('THE-SCREEN');
    expect(prompt).toContain('"substituted"'); // the verdict travels in verbatim
    expect(prompt).toContain('a pushbutton appears instead');
  });

  it('carries the three triage rules verbatim (the two calibration nights, encoded)', () => {
    const prompt = buildVerifierPrompt(input);
    expect(prompt).toContain('A limitation the screen itself declares is honest-limitation — one surfaced limitation is ONE honest-limitation, never a silent-defect.');
    expect(prompt).toContain('A silent-defect verdict must QUOTE the transcript promise AND state exactly what the artifact FAILED to show — no quote, no claim.');
    expect(prompt).toContain('A judge-error verdict must QUOTE the judge text that contradicts the transcript or the artifact.');
  });

  it('canary framing appears IFF canary (the rubber-stamp probe)', () => {
    expect(buildVerifierPrompt(input)).not.toContain('CANARY');
    const canaryPrompt = buildVerifierPrompt({ ...input, canary: true });
    expect(canaryPrompt).toContain('CANARY');
    expect(canaryPrompt).toContain('fulfilled:true'); // the framing names what is being audited
  });
});

describe('verifyConversation — defensive narrowing', () => {
  it('returns a well-formed TriageVerdict intact', async () => {
    const verdict: TriageVerdict = {
      bucket: 'silent-defect',
      reasoning: 'the reed switch vanished from the screen',
      evidenceQuotes: ['a door alarm with a reed switch', '1× TS-1187A-B — pushbutton'],
    };
    const mock = new MockLlmClient({ structured: verdict });
    await expect(verifyConversation(mock, input)).resolves.toEqual(verdict);
  });

  it('throws on a malformed verdict and on an off-enum bucket', async () => {
    await expect(
      verifyConversation(new MockLlmClient({ structured: { bucket: 'meh' } }), input),
    ).rejects.toThrow(/malformed/i);
    await expect(
      verifyConversation(
        new MockLlmClient({ structured: { bucket: 'vibes', reasoning: 'x', evidenceQuotes: [] } }),
        input,
      ),
    ).rejects.toThrow(/malformed/i);
  });
});

describe('isTriageVerdict — the narrower', () => {
  it('accepts the three buckets and rejects missing fields', () => {
    for (const bucket of ['honest-limitation', 'silent-defect', 'judge-error']) {
      expect(isTriageVerdict({ bucket, reasoning: 'r', evidenceQuotes: ['q'] })).toBe(true);
    }
    expect(isTriageVerdict({ bucket: 'silent-defect', reasoning: 'r' })).toBe(false); // no quotes array
    expect(isTriageVerdict({ bucket: 'silent-defect', reasoning: 'r', evidenceQuotes: [1] })).toBe(false);
  });
});
