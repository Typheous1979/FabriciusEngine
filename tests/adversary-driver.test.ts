// M7 Layer 3 — driver loop mechanics + the run report, fully deterministic (scripted session deps, a
// scripted hobbyist LlmClient, MockLlmClient as the judge — no network). The load-bearing locks: the
// hobbyist genuinely sees the LIVE transcript (the driver captures the session's transcript reference —
// no parsing of printed output); a budget stop mid-flight yields a graceful partial record and the
// report still writes; every written report file passes the closing-keyword self-check mechanically.

import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runAdversaryConversation, type ConversationRecord } from '../src/adversary/driver';
import { buildDigest, buildIssueDrafts, writeRunReport, type RunReport } from '../src/adversary/report';
import { buildPersona } from '../src/adversary/personas';
import { MockLlmClient } from '../src/shared/llm/mock-llm-client';
import { BudgetExceededError } from '../src/shared/llm/usage-meter';
import type { GenerateOutcome, InterviewSessionDeps } from '../src/cli/interview-session';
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

  it('the digest names outcomes, flags by kind, the recovery finding, raw tokens, and the unpriced warning', () => {
    const digest = buildDigest(report);
    expect(digest).toContain('turn-capped');
    expect(digest).toContain('extraction-failed-recovered');
    expect(digest).toContain('omitted'); // the flag taxonomy
    expect(digest).toContain('motor-dc'); // the recovery firing is a FINDING (operator-ratified)
    expect(digest).toContain('1000'); // raw tokens are never hidden...
    expect(digest.toLowerCase()).toContain('unpriced'); // ...and unpriced volume is loud
    expect(digest).toContain('stopped on budget'); // a partial run says so
  });

  it('issue drafts are observation-shaped with the deferral footer; NOTHING is auto-filed', () => {
    const drafts = buildIssueDrafts(report);
    expect(drafts.length).toBeGreaterThanOrEqual(2); // the judge flag + the recovery finding
    for (const d of drafts) {
      expect(d.body).toContain('Deferred — human-authored decision required.');
      expect(d.filename).toMatch(/^flag-\d{2}-[a-z-]+\.md$/);
    }
    expect(drafts.some((d) => d.body.includes('speaker'))).toBe(true);
    expect(drafts.some((d) => d.body.includes('motor-dc'))).toBe(true);
  });

  it('writeRunReport lands run-report.json, digest.md, and the drafts — and EVERY file is keyword-safe', () => {
    const dir = mkdtempSync(join(tmpdir(), 'adversary-report-'));
    const written = writeRunReport(dir, report);

    expect(existsSync(join(dir, 'run-report.json'))).toBe(true);
    expect(existsSync(join(dir, 'digest.md'))).toBe(true);
    const parsed = JSON.parse(readFileSync(join(dir, 'run-report.json'), 'utf8')) as RunReport;
    expect(parsed.records).toHaveLength(2);
    expect(parsed.records[1].failedExtractionValues).toEqual(['motor-dc']);
    expect(readdirSync(join(dir, 'issue-drafts')).length).toBeGreaterThanOrEqual(2);
    expect(written.length).toBeGreaterThanOrEqual(4);

    // the mechanical closing-keyword self-check, run against every written file
    const KEYWORD = /(clos(e[sd]?|ing)|fix(e[sd])?|resolve[sd]?) #[0-9]+/i;
    for (const path of written) {
      expect(KEYWORD.test(readFileSync(path, 'utf8')), `${path} must be keyword-safe`).toBe(false);
    }
  });
});
