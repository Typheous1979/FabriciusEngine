// Measurable conversation efficiency (feat/conversation-efficiency §10) — three reviewed scripted
// conversations (simple clock / battery clock with suggested components / alarm-tone clock) run
// through the REAL turn handler with the REAL decision-ledger machinery, recording:
//   - number of questions (interviewer turns before the ready handoff);
//   - repeated-question count (a question whose annotated topic the CARRIED ledger already records
//     as decided or constrained — computed against the real merged state, asserted ZERO);
//   - unresolved critical fields (conversation-resolvable blockers from the REAL eligibility
//     preflight over the final requirements — asserted ZERO: efficiency never suppresses a
//     required safety question, it removes only redundant ones).
// The per-fixture maxQuestions are the REVIEWED REGRESSION CEILINGS: raising one is a deliberate,
// reviewed decision, never a silent drift. Deliberately NOT a word-count metric.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { handleTurn, type ApiDeps } from '../src/api/handlers';
import { initialContinuationState, type ContinuationState } from '../src/api/contract';
import { READY_FOR_REVIEW_MESSAGE } from '../src/modules/conversation/completion-judgment';
import { assessGenerationEligibility } from '../src/application/generation-eligibility';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { applyRequirementsDefaults, validateRequirements } from '../src/shared/models';
import { containsInaccessibleEvidenceRequest } from '../src/modules/conversation/interviewer';
import { topicStatus } from '../src/modules/conversation/decision-ledger';
import type { CompletionJudgment } from '../src/shared/models';

interface EfficiencyTurn {
  user: string;
  judge: CompletionJudgment;
  reply?: string;
  asksTopic?: string;
  /** Marks a question that asks for exact manufacturer/model identity (ceiling: at most one). */
  asksExactIdentity?: boolean;
}
interface EfficiencyFixture {
  name: string;
  description: string;
  maxQuestions: number;
  /** The adversary deadlock ceiling: exact-identity questions permitted in the whole interview. */
  maxExactIdentityQuestions?: number;
  /** True when the design intentionally ends with an UNRESOLVED exact part — the identity gap is
   *  conversation-resolvable by design and must remain visible at review (PR #93). */
  expectsUnresolvedExactPart?: boolean;
  turns: EfficiencyTurn[];
  requirements: object;
}

const DIR = join(import.meta.dirname, 'fixtures', 'conversation-efficiency');
const fixtures: EfficiencyFixture[] = readdirSync(DIR)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(readFileSync(join(DIR, f), 'utf8')) as EfficiencyFixture);

/** Run one scripted conversation through the REAL handleTurn, returning the recorded metrics. */
async function runConversation(fixture: EfficiencyFixture): Promise<{
  questions: number;
  repeatedQuestions: number;
  exactIdentityQuestions: number;
  evidenceRequests: number;
  ready: boolean;
  finalState: ContinuationState;
}> {
  let state: ContinuationState = initialContinuationState();
  let questions = 0;
  let repeatedQuestions = 0;
  let exactIdentityQuestions = 0;
  let evidenceRequests = 0;
  let ready = false;

  for (const turn of fixture.turns) {
    const deps: ApiDeps = {
      model: 'scripted',
      keyConfigured: true,
      session: {
        nextTurn: () => Promise.resolve(turn.reply ?? 'unused'),
        judge: () => Promise.resolve(turn.judge),
        extract: () => Promise.reject(new Error('unused')),
        recommend: () => Promise.reject(new Error('unused')),
        eligibility: () => Promise.reject(new Error('unused')),
      },
    };
    const carried: ContinuationState = {
      ...state,
      transcript: { turns: [...state.transcript.turns, { role: 'user', content: turn.user }] },
    };
    const result = await handleTurn(deps, { state: carried });
    expect(result.status, `${fixture.name}: turn "${turn.user}" must succeed`).toBe(200);
    const body = result.body as { reply: string; state: ContinuationState };
    if (body.reply === READY_FOR_REVIEW_MESSAGE) {
      ready = true;
    } else {
      questions += 1;
      if (turn.asksExactIdentity === true) exactIdentityQuestions += 1;
      // the deadlock class: a reply asking for a link/photo/product page never reaches the person
      // (the handler rejects it) — counted here so the ceiling is explicit, not incidental
      if (containsInaccessibleEvidenceRequest(body.reply)) evidenceRequests += 1;
      // a repeated question: its annotated topic is already decided/constrained in the ledger the
      // REAL merge produced for this turn
      const settled = (body.state.decisions ?? []).filter(
        (d) => d.kind === 'decision' || d.kind === 'constraint',
      );
      if (
        turn.asksTopic !== undefined &&
        settled.some((d) => d.topic.toLowerCase() === turn.asksTopic?.toLowerCase())
      ) {
        repeatedQuestions += 1;
      }
    }
    state = body.state;
  }
  return { questions, repeatedQuestions, exactIdentityQuestions, evidenceRequests, ready, finalState: state };
}

describe('conversation efficiency — reviewed regression ceilings over the real turn machinery', () => {
  it('loads exactly the reviewed fixtures with valid final requirements', () => {
    expect(fixtures.map((f) => f.name).sort()).toEqual([
      'alarm-tone-clock',
      'battery-clock',
      'simple-clock',
      'unknown-board-clock',
    ]);
    for (const f of fixtures) {
      const result = validateRequirements(applyRequirementsDefaults(f.requirements));
      expect(result.valid, `${f.name} requirements: ${result.errors.join('; ')}`).toBe(true);
    }
  });

  for (const fixture of fixtures) {
    describe(fixture.name, () => {
      it(`reaches ready within the ceiling (≤${fixture.maxQuestions} questions) with ZERO repeats`, async () => {
        const metrics = await runConversation(fixture);
        expect(metrics.ready, 'the conversation must reach the ready handoff').toBe(true);
        expect(
          metrics.questions,
          `question count ${metrics.questions} exceeds the reviewed ceiling`,
        ).toBeLessThanOrEqual(fixture.maxQuestions);
        expect(metrics.repeatedQuestions, 'no question may repeat a settled topic').toBe(0);
      });

      it('leaves ZERO unresolved conversation-critical fields (safety questions were all asked)', async () => {
        const req = applyRequirementsDefaults(fixture.requirements);
        const eligibility = await assessGenerationEligibility(req, new FixtureComponentSearchProvider());
        const conversationCritical = eligibility.blockers.filter(
          (b) => b.ownership === 'conversation-resolvable',
        );
        if (fixture.expectsUnresolvedExactPart === true) {
          // the identity gap is the POINT of this fixture: asked once, carried, visible at review
          expect(conversationCritical.map((b) => b.code)).toEqual(['board-identity-unknown']);
        } else {
          expect(conversationCritical).toEqual([]);
        }
      });

      it('an accepted suggestion ends as a DECISION in the carried ledger (never a dangling proposal)', async () => {
        const metrics = await runConversation(fixture);
        const dangling = (metrics.finalState.decisions ?? []).filter((d) => d.kind === 'proposal');
        expect(dangling).toEqual([]);
      });

      it('asks for exact identity at most once and NEVER requests inaccessible evidence', async () => {
        const metrics = await runConversation(fixture);
        expect(metrics.exactIdentityQuestions).toBeLessThanOrEqual(
          fixture.maxExactIdentityQuestions ?? 1,
        );
        expect(metrics.evidenceRequests, 'no link/photo/product-page request may reach the person').toBe(0);
      });
    });
  }

  it('the deadlock fixture records the unresolved exact part and STILL reaches ready-for-review', async () => {
    const fixture = fixtures.find((f) => f.name === 'unknown-board-clock')!;
    const metrics = await runConversation(fixture);
    expect(metrics.ready, 'an unobtainable fact must never stall the interview').toBe(true);
    expect(metrics.exactIdentityQuestions).toBe(1);
    expect(metrics.evidenceRequests).toBe(0);
    expect(metrics.repeatedQuestions).toBe(0);
    // the gap stays visible and never returns as a question
    expect(topicStatus(metrics.finalState.decisions ?? [], 'exact board')).toBe(
      'unresolved-after-answer',
    );
  });

  it('the safety backstop is intact: missing power information is still a blocking question', async () => {
    // the same machinery must still surface missing power — efficiency removes redundancy, not safety
    const bare = applyRequirementsDefaults({
      projectType: 'other',
      mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
      supply: { railVolts: 0, source: 'unspecified' },
      functions: ['display-oled'],
    });
    const eligibility = await assessGenerationEligibility(bare, new FixtureComponentSearchProvider());
    expect(
      eligibility.blockers.some((b) => b.ownership === 'conversation-resolvable'),
    ).toBe(true);
  });
});
