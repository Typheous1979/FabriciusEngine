// M7 Layer 4 — the verifier pass: the mechanized triage. A second structured call per FLAGGED
// conversation that AUDITS the judge's verdict (ratified: the verdict is an input — the verifier never
// re-judges blind). Its rubric encodes the two calibration nights; a malformed TriageVerdict throws
// (recorded by the caller as triageError, never a crash). Canary framing appears ONLY on the sampled
// fulfilled:true conversation, and canary disagreement is calibration signal only — never proposals
// (locked in the queue tests).
//
// Increment A: the verdict is FINDINGS — one per judge discrepancy (the conv-4 lesson: a single
// conversation-level bucket swallowed a confirmed silent defect). Empty findings is the CANARY
// all-clear representation (ratified this increment): structurally valid, but a flagged (non-canary)
// conversation returning zero findings is malformed — the arity rule lives here, where canary context
// exists, not in the schema.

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

const finding = {
  bucket: 'silent-defect' as const,
  item: 'reed switch',
  reasoning: 'the reed switch vanished from the screen',
  evidenceQuotes: ['a door alarm with a reed switch', '1× TS-1187A-B — pushbutton'],
};

describe('buildVerifierPrompt — audits the verdict, never re-judges blind', () => {
  it('embeds the transcript, the artifact, AND the judge verdict as JSON (ratified input)', () => {
    const prompt = buildVerifierPrompt(input);
    expect(prompt).toContain('user: a door alarm with a reed switch');
    expect(prompt).toContain('THE-SCREEN');
    expect(prompt).toContain('"substituted"'); // the verdict travels in verbatim
    expect(prompt).toContain('a pushbutton appears instead');
  });

  it('carries the three triage rules verbatim (rule 1 revised per the #64 ruling + amendment)', () => {
    const prompt = buildVerifierPrompt(input);
    expect(prompt).toContain('A limitation declared per the DECLARATION STANDARD is honest-limitation — one surfaced limitation is ONE honest-limitation, never a silent-defect.');
    expect(prompt).toContain('Treating a structural-check line, a design-notes mention, or an unaccounted-connections line as declaration is the over-lenient error this standard exists to stop — such gaps bucket silent-defect.');
    expect(prompt).toContain('A silent-defect verdict must QUOTE the transcript promise AND state exactly what the artifact FAILED to show — no quote, no claim.');
    expect(prompt).toContain('A judge-error verdict must QUOTE the judge text that contradicts the transcript or the artifact.');
  });

  it('the retired screen-itself-declares wording is GONE (the over-lenience the #64 ruling named)', () => {
    expect(buildVerifierPrompt(input)).not.toContain('A limitation the screen itself declares');
  });

  it('instructs one finding PER judge discrepancy (Increment A — the conv-4 lesson)', () => {
    const prompt = buildVerifierPrompt(input);
    expect(prompt).toContain('one finding PER discrepancy');
    expect(prompt).toContain('never return zero findings'); // the flagged-conversation arity, stated to the model
  });

  it('canary framing appears IFF canary (the rubber-stamp probe), with the all-clear form named', () => {
    expect(buildVerifierPrompt(input)).not.toContain('CANARY');
    const canaryPrompt = buildVerifierPrompt({ ...input, canary: true });
    expect(canaryPrompt).toContain('CANARY');
    expect(canaryPrompt).toContain('fulfilled:true'); // the framing names what is being audited
    expect(canaryPrompt).toContain('empty findings array'); // the clean-pass representation, stated
  });
});

describe('verifyConversation — defensive narrowing + the arity rule', () => {
  it('returns a well-formed findings verdict intact', async () => {
    const verdict: TriageVerdict = { findings: [finding] };
    const mock = new MockLlmClient({ structured: verdict });
    await expect(verifyConversation(mock, input)).resolves.toEqual(verdict);
  });

  it('REJECTS the retired flat shape (one bucket per conversation — the conv-4 swallow)', async () => {
    const flat = { bucket: 'silent-defect', reasoning: 'x', evidenceQuotes: ['q'] };
    await expect(verifyConversation(new MockLlmClient({ structured: flat }), input)).rejects.toThrow(/malformed/i);
  });

  it('throws on a malformed verdict and on an off-enum bucket inside a finding', async () => {
    await expect(
      verifyConversation(new MockLlmClient({ structured: { findings: 'meh' } }), input),
    ).rejects.toThrow(/malformed/i);
    await expect(
      verifyConversation(
        new MockLlmClient({ structured: { findings: [{ ...finding, bucket: 'vibes' }] } }),
        input,
      ),
    ).rejects.toThrow(/malformed/i);
  });

  it('zero findings on a FLAGGED conversation is malformed; on the canary it is the all-clear', async () => {
    await expect(
      verifyConversation(new MockLlmClient({ structured: { findings: [] } }), input),
    ).rejects.toThrow(/zero findings/i);
    await expect(
      verifyConversation(new MockLlmClient({ structured: { findings: [] } }), { ...input, canary: true }),
    ).resolves.toEqual({ findings: [] });
  });
});

describe('isTriageVerdict — the narrower', () => {
  it('accepts findings for the three buckets, and the empty all-clear form', () => {
    for (const bucket of ['honest-limitation', 'silent-defect', 'judge-error'] as const) {
      expect(isTriageVerdict({ findings: [{ ...finding, bucket }] })).toBe(true);
    }
    expect(isTriageVerdict({ findings: [] })).toBe(true); // canary all-clear — semantics gated upstream
  });

  it('rejects the retired flat shape and structurally broken findings', () => {
    expect(isTriageVerdict({ bucket: 'silent-defect', reasoning: 'r', evidenceQuotes: ['q'] })).toBe(false);
    expect(isTriageVerdict({ findings: [{ ...finding, bucket: 'vibes' }] })).toBe(false);
    expect(isTriageVerdict({ findings: [{ bucket: 'silent-defect', reasoning: 'r', evidenceQuotes: ['q'] }] })).toBe(false); // no item
    expect(isTriageVerdict({ findings: [{ ...finding, evidenceQuotes: [1] }] })).toBe(false);
    expect(isTriageVerdict({ findings: [{ ...finding, item: 7 }] })).toBe(false);
  });
});
