// M7 Layer 3 — driver loop mechanics + the run report, fully deterministic (scripted session deps, a
// scripted hobbyist LlmClient, MockLlmClient as the judge — no network). The load-bearing locks: the
// hobbyist genuinely sees the LIVE transcript (the driver captures the session's transcript reference —
// no parsing of printed output); a budget stop mid-flight yields a graceful partial record and the
// report still writes; every written report file passes the closing-keyword self-check mechanically.

import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runAdversaryConversation, verifyRecord, type ConversationRecord } from '../src/adversary/driver';
import type { TriageVerdict } from '../src/shared/models';
import { buildDigest, writeRunReport, type RunReport } from '../src/adversary/report';
import { buildPersona } from '../src/adversary/personas';
import { MockLlmClient } from '../src/shared/llm/mock-llm-client';
import { BudgetExceededError } from '../src/shared/llm/usage-meter';
import type { GenerateOutcome, InterviewSessionDeps } from '../src/application/interview-session';
import type { LlmClient } from '../src/shared/llm/llm-client';
import { applyRequirementsDefaults, type AdversaryVerdict, type CompletionJudgment } from '../src/shared/models';

const CONTINUE: CompletionJudgment = { done: false, sufficient: false, missing: 'more' };
const REQ = applyRequirementsDefaults({});
const OK: GenerateOutcome = { ok: true, requirements: REQ, rendered: 'THE-RENDERED-ARTIFACT' };
const VERDICT: AdversaryVerdict = {
  fulfilled: false,
  discrepancies: [{ kind: 'omitted', item: 'speaker', evidence: 'asked for, absent from the list' }],
};

/** Scripted production deps (the system under test is stubbed deterministically at the seam). */
function scriptedSessionDeps(judgments: CompletionJudgment[], outcomes: GenerateOutcome[]): InterviewSessionDeps {
  return {
    nextTurn: (t) => Promise.resolve(`interviewer-turn-${t.turns.length}`),
    judge: () => {
      const j = judgments.shift();
      if (j === undefined) throw new Error('judge over-called');
      return Promise.resolve(j);
    },
    generate: (_t, print, _prior) => {
      const o = outcomes.shift();
      if (o === undefined) throw new Error('generate over-called');
      if (o.ok) print(o.rendered);
      return Promise.resolve(o);
    },
  };
}

/** A scripted hobbyist: canned replies in order; every prompt it was shown is captured. */
function scriptedHobbyist(replies: string[]): { client: LlmClient; prompts: string[] } {
  const prompts: string[] = [];
  let i = 0;
  const client: LlmClient = {
    complete: (prompt: string) => {
      prompts.push(prompt);
      const r = replies[i++];
      if (r === undefined) throw new Error('hobbyist over-called');
      return typeof r === 'string' ? Promise.resolve(r) : r;
    },
    extractStructured: <T>(_p: string, _s: string) => Promise.reject(new Error('hobbyist never extracts')) as Promise<T>,
  };
  return { client, prompts };
}

describe('runAdversaryConversation — loop mechanics', () => {
  it('drives the session to the cap, judges it, and the hobbyist saw the LIVE transcript', async () => {
    const hobbyist = scriptedHobbyist(['I want a doorbell', 'two buttons please']);
    const record = await runAdversaryConversation(1, 42, {
      sessionDeps: scriptedSessionDeps([CONTINUE, CONTINUE], [OK]),
      hobbyist: hobbyist.client,
      judgeClient: new MockLlmClient({ structured: VERDICT }),
      maxUserTurns: 2,
    });

    expect(record.index).toBe(1);
    expect(record.personaSeed).toBe(42);
    expect(record.persona).toEqual(buildPersona(42));
    expect(record.outcome).toBe('turn-capped');
    // the injected override terminated it, judgeable
    expect(record.turns[record.turns.length - 1]).toEqual({ role: 'user', content: 'generate it' });
    expect(record.renderedArtifact).toBe('THE-RENDERED-ARTIFACT');
    expect(record.verdict).toEqual(VERDICT);
    // the LIVE-transcript capture: the hobbyist's FIRST prompt already contains the interviewer's opening
    expect(hobbyist.prompts[0]).toContain('interviewer: interviewer-turn-0');
    // and its SECOND prompt contains its own first reply — the mirror is the real object, not a re-parse
    expect(hobbyist.prompts[1]).toContain('you: I want a doorbell');
    expect(record.said.length).toBeGreaterThan(0);
  });

  it('an empty hobbyist reply is substituted (an empty line would loop the session forever, paid)', async () => {
    const hobbyist = scriptedHobbyist(['   ', 'a nightlight']);
    const record = await runAdversaryConversation(1, 1, {
      sessionDeps: scriptedSessionDeps([CONTINUE, CONTINUE], [OK]),
      hobbyist: hobbyist.client,
      judgeClient: new MockLlmClient({ structured: VERDICT }),
      maxUserTurns: 2,
    });
    expect(record.outcome).toBe('turn-capped');
    expect(record.turns.some((t) => t.role === 'user' && t.content === '(no answer)')).toBe(true);
  });

  it("a budget stop mid-conversation -> outcome 'budget-stopped', judge SKIPPED (never spends past the cap)", async () => {
    const hobbyist: LlmClient = {
      complete: () => Promise.reject(new BudgetExceededError(2.01, 2)),
      extractStructured: <T>() => Promise.reject(new Error('unused')) as Promise<T>,
    };
    const judge = new MockLlmClient({ structured: VERDICT });
    const record = await runAdversaryConversation(3, 9, {
      sessionDeps: scriptedSessionDeps([], []),
      hobbyist,
      judgeClient: judge,
      maxUserTurns: 24,
    });

    expect(record.outcome).toBe('budget-stopped');
    expect(record.verdict).toBeNull();
    expect(record.judgeSkipped).toBe('budget-stopped');
    expect(judge.extractPrompts).toHaveLength(0); // the judge was never called
  });

  it('a malformed judge verdict lands as judgeError — a recorded judge failure, never a crash', async () => {
    const hobbyist = scriptedHobbyist(['a thing']);
    const record = await runAdversaryConversation(1, 5, {
      sessionDeps: scriptedSessionDeps([CONTINUE], [OK]),
      hobbyist: hobbyist.client,
      judgeClient: new MockLlmClient({ structured: { nope: true } }),
      maxUserTurns: 1,
    });

    expect(record.outcome).toBe('turn-capped');
    expect(record.verdict).toBeNull();
    expect(record.judgeError).toMatch(/malformed/i);
  });
});

// ── M7 Layer 4: the verifier pass — only fulfilled:false conversations are verified; budget-stopped is
// never verified (a verifier call would spend past the cap); a verifier failure is a recorded fact.
const TRIAGE: TriageVerdict = {
  findings: [
    {
      bucket: 'silent-defect',
      item: 'reed switch',
      reasoning: 'the screen hides the reed switch',
      evidenceQuotes: ['a doorbell', 'pushbutton'],
    },
  ],
};

describe('runAdversaryConversation — the verifier pass (M7 Layer 4)', () => {
  it('a fulfilled:false conversation is verified; the triage lands on the record', async () => {
    const hobbyist = scriptedHobbyist(['a thing']);
    const verifier = new MockLlmClient({ structured: TRIAGE });
    const record = await runAdversaryConversation(1, 5, {
      sessionDeps: scriptedSessionDeps([CONTINUE], [OK]),
      hobbyist: hobbyist.client,
      judgeClient: new MockLlmClient({ structured: VERDICT }), // fulfilled:false
      verifier,
      maxUserTurns: 1,
    });
    expect(record.triage).toEqual(TRIAGE);
    expect(verifier.extractPrompts).toHaveLength(1);
    expect(verifier.extractPrompts[0]).toContain('"omitted"'); // the judge verdict travels in (ratified)
  });

  it('a fulfilled:true conversation is NOT verified in the loop (the canary is run-level, separate)', async () => {
    const hobbyist = scriptedHobbyist(['a thing']);
    const verifier = new MockLlmClient({ structured: TRIAGE });
    const record = await runAdversaryConversation(1, 5, {
      sessionDeps: scriptedSessionDeps([CONTINUE], [OK]),
      hobbyist: hobbyist.client,
      judgeClient: new MockLlmClient({ structured: { fulfilled: true, discrepancies: [] } }),
      verifier,
      maxUserTurns: 1,
    });
    expect(record.triage).toBeUndefined();
    expect(verifier.extractPrompts).toHaveLength(0);
  });

  it('budget-stopped: judge AND verifier both skipped — never a call past the cap', async () => {
    const hobbyist: LlmClient = {
      complete: () => Promise.reject(new BudgetExceededError(2.01, 2)),
      extractStructured: <T>() => Promise.reject(new Error('unused')) as Promise<T>,
    };
    const verifier = new MockLlmClient({ structured: TRIAGE });
    const record = await runAdversaryConversation(1, 9, {
      sessionDeps: scriptedSessionDeps([], []),
      hobbyist,
      judgeClient: new MockLlmClient({ structured: VERDICT }),
      verifier,
      maxUserTurns: 4,
    });
    expect(record.outcome).toBe('budget-stopped');
    expect(verifier.extractPrompts).toHaveLength(0);
  });

  it('a malformed triage lands as triageError — recorded, never a crash', async () => {
    const hobbyist = scriptedHobbyist(['a thing']);
    const record = await runAdversaryConversation(1, 5, {
      sessionDeps: scriptedSessionDeps([CONTINUE], [OK]),
      hobbyist: hobbyist.client,
      judgeClient: new MockLlmClient({ structured: VERDICT }),
      verifier: new MockLlmClient({ structured: { nope: 1 } }),
      maxUserTurns: 1,
    });
    expect(record.triage).toBeNull();
    expect(record.triageError).toMatch(/malformed/i);
  });

  it('verifyRecord with canary framing marks the record and the prompt (the run-level canary path)', async () => {
    const hobbyist = scriptedHobbyist(['a thing']);
    const record = await runAdversaryConversation(1, 5, {
      sessionDeps: scriptedSessionDeps([CONTINUE], [OK]),
      hobbyist: hobbyist.client,
      judgeClient: new MockLlmClient({ structured: { fulfilled: true, discrepancies: [] } }),
      maxUserTurns: 1,
    });
    const verifier = new MockLlmClient({ structured: { findings: [{ ...TRIAGE.findings[0], bucket: 'honest-limitation' }] } });
    await verifyRecord(verifier, record, true);
    expect(record.canary).toBe(true);
    expect(record.triage?.findings[0].bucket).toBe('honest-limitation');
    expect(verifier.extractPrompts[0]).toContain('CANARY');
  });
});

describe('the run report — partial-safe, keyword-safe, Layer-4-shaped', () => {
  const failedRecord: ConversationRecord = {
    index: 2,
    personaSeed: 43,
    persona: buildPersona(43),
    outcome: 'extraction-failed-recovered',
    turns: [{ role: 'user', content: 'a rover with two DC motors' }],
    said: ['recovery message shown'],
    failedExtractionValues: ['motor-dc'],
    verdict: null,
    judgeError: undefined,
  };
  const okRecord: ConversationRecord = {
    index: 1,
    personaSeed: 42,
    persona: buildPersona(42),
    outcome: 'turn-capped',
    turns: [{ role: 'user', content: 'a doorbell' }],
    said: [],
    extractedRequirements: REQ,
    renderedArtifact: 'THE-RENDERED-ARTIFACT',
    verdict: VERDICT,
  };
  const report: RunReport = {
    config: {
      startedAt: '2026-07-05T00:00:00.000Z',
      productionModel: 'claude-haiku-4-5-20251001',
      hobbyistModel: 'claude-haiku-4-5-20251001',
      judgeModel: 'claude-sonnet-4-6',
      budgetUsd: 2,
      conversations: 10,
      maxUserTurns: 24,
      baseSeed: 42,
    },
    stopReason: 'budget',
    records: [okRecord, failedRecord],
    totals: {
      grand: { inputTokens: 1000, outputTokens: 200, usd: 0.02, estimated: true },
      perModel: {
        'claude-haiku-4-5-20251001': { inputTokens: 900, outputTokens: 180, usd: 0.02, priced: true },
        'ollama:llama3': { inputTokens: 100, outputTokens: 20, usd: 0, priced: false },
      },
    },
  };

  it('the digest (Layer-4 pattern form) still names outcomes, the recovery finding, raw tokens, and the unpriced warning', () => {
    const digest = buildDigest(report);
    expect(digest).toContain('turn-capped'); // the conversations-table record
    expect(digest).toContain('extraction-failed-recovered');
    expect(digest).toContain('motor-dc'); // the recovery firing accumulates as a capability pattern
    expect(digest).toContain('1000'); // raw tokens are never hidden...
    expect(digest.toLowerCase()).toContain('unpriced'); // ...and unpriced volume is loud
    expect(digest).toContain('stopped on budget'); // a partial run says so
    expect(digest).toContain('headroom'); // the meter line carries cap headroom (Layer 4)
  });

  it('writeRunReport lands run-report.json + digest.md — and EVERY file is keyword-safe (drafting moved to the queue)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'adversary-report-'));
    const written = writeRunReport(dir, report);

    expect(existsSync(join(dir, 'run-report.json'))).toBe(true);
    expect(existsSync(join(dir, 'digest.md'))).toBe(true);
    const parsed = JSON.parse(readFileSync(join(dir, 'run-report.json'), 'utf8')) as RunReport;
    expect(parsed.records).toHaveLength(2);
    expect(parsed.records[1].failedExtractionValues).toEqual(['motor-dc']);
    expect(existsSync(join(dir, 'issue-drafts'))).toBe(false); // retired: drafts live in proposals/ (Layer 4)
    expect(written).toHaveLength(2);

    // the mechanical closing-keyword self-check, run against every written file
    const KEYWORD = /(clos(e[sd]?|ing)|fix(e[sd])?|resolve[sd]?) #[0-9]+/i;
    for (const path of written) {
      expect(KEYWORD.test(readFileSync(path, 'utf8')), `${path} must be keyword-safe`).toBe(false);
    }
  });
});
