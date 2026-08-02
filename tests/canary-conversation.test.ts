// Increment B Part D (M7, operator-SIGNED via the plan approval — exactly this additive export and
// nothing else): the designed-to-pass canary conversation. CANARY_BRIEF is deliberately NOT in
// BRIEF_POOL — appending would remap every seed→brief assignment (buildPersona picks by pool length)
// and silently change what run-1's recorded seeds mean. It rides as a fixed persona handed to the
// driver as an override. Operator condition, locked here: the extra conversation is NEVER
// special-cased out of findings — if the designed-to-pass brief fails, it books like any conversation.

import { describe, it, expect } from 'vitest';
import { runAdversaryConversation } from '../src/adversary/driver';
import { BRIEF_POOL, CANARY_BRIEF, CANARY_PERSONA, buildPersona } from '../src/adversary/personas';
import { collectRunPatterns } from '../src/adversary/patterns';
import { MockLlmClient } from '../src/shared/llm/mock-llm-client';
import { applyRequirementsDefaults, type AdversaryVerdict, type CompletionJudgment } from '../src/shared/models';
import type { GenerateOutcome, InterviewSessionDeps } from '../src/application/interview-session';

const CONTINUE: CompletionJudgment = { done: false, sufficient: false, missing: 'more' };
const OK: GenerateOutcome = { ok: true, requirements: applyRequirementsDefaults({}), rendered: 'THE-SCREEN' };

function scriptedSessionDeps(judgments: CompletionJudgment[], outcomes: GenerateOutcome[]): InterviewSessionDeps {
  return {
    nextTurn: (t) => Promise.resolve(`interviewer-turn-${t.turns.length}`),
    judge: () => Promise.resolve(judgments.shift() ?? CONTINUE),
    generate: (_t, print) => {
      const o = outcomes.shift();
      if (o === undefined) throw new Error('generate over-called');
      if (o.ok) print(o.rendered);
      return Promise.resolve(o);
    },
  };
}

const scriptedHobbyist = (reply: string) => new MockLlmClient({ complete: reply });

describe('CANARY_BRIEF / CANARY_PERSONA — additive, never a pool remap', () => {
  it('the brief is covered, designed-to-pass, and NOT in BRIEF_POOL (pool stays 10)', () => {
    expect(CANARY_BRIEF.coverage).toBe('covered');
    expect(BRIEF_POOL).toHaveLength(10);
    expect(BRIEF_POOL.some((b) => b.id === CANARY_BRIEF.id)).toBe(false);
    expect(CANARY_PERSONA.brief).toBe(CANARY_BRIEF);
    expect(CANARY_PERSONA.quirk).toBe('none');
  });

  it('BRIEF_POOL seed mapping is byte-unchanged: run-1’s recorded seed→brief sequence still holds', () => {
    const run1 = [
      ['gps-tracker', 20260705],
      ['motor-rover', 20260706],
      ['volume-knob', 20260707],
      ['night-light', 20260708],
      ['gps-tracker', 20260709],
      ['door-alarm', 20260710],
      ['door-alarm', 20260711],
      ['servo-feeder', 20260712],
      ['gps-tracker', 20260713],
      ['speaker-doorbell', 20260714],
    ] as const;
    for (const [brief, seed] of run1) {
      expect(buildPersona(seed).brief.id, `seed ${seed}`).toBe(brief);
    }
  });
});

describe('the driver persona override — the canary conversation is a NORMAL conversation', () => {
  it('the override persona is used verbatim (no buildPersona derivation)', async () => {
    const record = await runAdversaryConversation(
      11,
      CANARY_PERSONA.seed,
      {
        sessionDeps: scriptedSessionDeps([CONTINUE], [OK]),
        hobbyist: scriptedHobbyist('just one LED please'),
        judgeClient: new MockLlmClient({ structured: { fulfilled: true, discrepancies: [] } }),
        maxUserTurns: 1,
      },
      CANARY_PERSONA,
    );
    expect(record.persona).toBe(CANARY_PERSONA);
    expect(record.persona.brief.id).toBe(CANARY_BRIEF.id);
    expect(record.index).toBe(11);
  });

  it('NEVER special-cased out of findings: a failing canary brief books a normal silent-defect', async () => {
    const failVerdict: AdversaryVerdict = {
      fulfilled: false,
      discrepancies: [{ kind: 'omitted', item: 'the LED', evidence: 'promised, absent from the list' }],
    };
    const record = await runAdversaryConversation(
      11,
      CANARY_PERSONA.seed,
      {
        sessionDeps: scriptedSessionDeps([CONTINUE], [OK]),
        hobbyist: scriptedHobbyist('just one LED please'),
        judgeClient: new MockLlmClient({ structured: failVerdict }),
        verifier: new MockLlmClient({
          structured: { findings: [{ bucket: 'silent-defect', item: 'the LED', reasoning: 'hidden', evidenceQuotes: ['promised, absent'] }] },
        }),
        maxUserTurns: 1,
      },
      CANARY_PERSONA,
    );
    expect(record.triage?.findings[0].bucket).toBe('silent-defect'); // verified in-line like any flagged conversation
    expect(record.canary).toBeUndefined(); // fulfilled:false never becomes the run-level canary
    const patterns = collectRunPatterns([record]);
    expect(patterns.silentDefects.has(`${CANARY_BRIEF.id}:silent-defect`)).toBe(true); // books normally
  });
});
