// M7 Layer 3 — the ONE env-gated live smoke: a single real adversary conversation end to end on a tiny
// budget (an outcome and a verdict arrive). SELF-SKIPS without ANTHROPIC_API_KEY (the HAS_KEY idiom) so
// CI stays hermetic — no secret in CI → skipped, not failed. Both roles run Haiku and the turn cap is
// small to bound the cost (~a few cents); the report goes to a temp dir, never the repo's reports/.

import { describe, it, expect } from 'vitest';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AnthropicLlmClient } from '../src/shared/llm/anthropic-llm-client';
import { UsageMeter } from '../src/shared/llm/usage-meter';
import { LlmConversationModule } from '../src/modules/conversation/conversation-module';
import { Interviewer } from '../src/modules/conversation/interviewer';
import { ConversationStateMachine } from '../src/modules/conversation/conversation-state-machine';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { generateDesign, type InterviewSessionDeps, type SessionOutcome } from '../src/application/interview-session';
import { runAdversaryConversation } from '../src/adversary/driver';
import { writeRunReport } from '../src/adversary/report';

const HAS_KEY = !!process.env.ANTHROPIC_API_KEY;
const HAIKU = 'claude-haiku-4-5-20251001';
const OUTCOMES: SessionOutcome[] = ['artifact', 'turn-capped', 'extraction-failed-recovered', 'budget-stopped', 'quit'];

describe('adversary — live smoke (env-gated; SKIPPED without ANTHROPIC_API_KEY)', () => {
  it.skipIf(!HAS_KEY)(
    'one real conversation yields an outcome, a verdict, metered spend, and a written report',
    async () => {
      const meter = new UsageMeter({ budgetUsd: 0.5 }); // the tiny hard cap — a real stop is a real result
      const client = new AnthropicLlmClient({ model: HAIKU, meter });
      const conversation = new LlmConversationModule(client);
      const interviewer = new Interviewer(client);
      const recommender = new TrivialRecommender();
      const provider = new FixtureComponentSearchProvider();
      const stateMachine = new ConversationStateMachine(client);
      const sessionDeps: InterviewSessionDeps = {
        nextTurn: (t, missing, extractionFailed) => interviewer.nextTurn(t, missing, extractionFailed),
        judge: (t) => stateMachine.judgeCompletion(t),
        generate: (t, print, prior) => generateDesign({ conversation, recommender, provider }, t, print, prior),
      };

      meter.beginConversation('smoke');
      const record = await runAdversaryConversation(1, 20260705, {
        sessionDeps,
        hobbyist: new AnthropicLlmClient({ model: HAIKU, meter }),
        judgeClient: new AnthropicLlmClient({ model: HAIKU, meter }),
        verifier: new AnthropicLlmClient({ model: HAIKU, meter }), // M7 L4: one real verified conversation end-to-end
        maxUserTurns: 6,
      });
      record.usage = meter.conversationTotal('smoke');

      // M7 Layer 4: when the judge flagged it, a TriageVerdict must have arrived (or its failure is
      // recorded) — the verifier is metered inside the same cap. Increment A: findings, one per judge
      // discrepancy — a flagged conversation never carries zero findings (the arity rule).
      if (record.verdict !== null && record.verdict.fulfilled === false && record.outcome !== 'budget-stopped') {
        const triaged =
          (record.triage !== null &&
            record.triage !== undefined &&
            record.triage.findings.length >= 1 &&
            record.triage.findings.every((f) => ['honest-limitation', 'silent-defect', 'judge-error'].includes(f.bucket))) ||
          record.triageError !== undefined;
        expect(triaged, `verifier neither triaged nor recorded an error: ${JSON.stringify(record.triage)}`).toBe(true);
      }

      // an outcome arrived, total over the union
      expect(OUTCOMES).toContain(record.outcome);
      // a verdict arrived (unless the tiny budget legitimately stopped the run first)
      if (record.outcome !== 'budget-stopped') {
        expect(record.verdict, `judge failed: ${record.judgeError ?? '(none)'}`).not.toBeNull();
      }
      // real spend was metered — raw tokens beside dollars
      expect(record.usage).toBeDefined();
      expect(record.usage!.inputTokens).toBeGreaterThan(0);
      expect(record.usage!.usd).toBeGreaterThan(0);
      // the transcript is a real captured dialogue
      expect(record.turns.length).toBeGreaterThan(0);
      // #56 conditional invariants (soft — they fire when the live model produces the shape): whenever
      // the conversation carried honesty state, the rendered deliverable must surface it.
      if (record.renderedArtifact !== undefined) {
        if (record.failedExtractionValues !== undefined && record.failedExtractionValues.length > 0) {
          expect(record.renderedArtifact).toContain('Discussed but not representable as parts:');
        }
        if (record.extractedRequirements?.notes) {
          expect(record.renderedArtifact).toContain('Design notes: ');
        }
      }

      // #50 soft invariant (fires when the live model produces the shape): a multiplied single-tag BOM
      // must never be silent — either the counts were attributed (no multiplication), or the remainder /
      // notes surface it on the screen the novice saw.
      if (record.renderedArtifact !== undefined) {
        const silentMultiplied =
          /(\d+)× TS-1187A-B/.test(record.renderedArtifact) &&
          Number(/(\d+)× TS-1187A-B/.exec(record.renderedArtifact)![1]) >= 3 &&
          !record.renderedArtifact.includes('unattributed') &&
          !record.renderedArtifact.includes('Design notes: ');
        expect(silentMultiplied, 'a multiplied pushbutton BOM rendered with no attribution surface').toBe(false);
      }

      // and the report writes (to a temp dir — never the repo's reports/)
      const dir = mkdtempSync(join(tmpdir(), 'adversary-smoke-'));
      const written = writeRunReport(dir, {
        config: {
          startedAt: new Date().toISOString(),
          productionModel: HAIKU,
          hobbyistModel: HAIKU,
          judgeModel: HAIKU,
          budgetUsd: 0.5,
          conversations: 1,
          maxUserTurns: 6,
          baseSeed: 20260705,
        },
        stopReason: record.outcome === 'budget-stopped' ? 'budget' : 'complete',
        records: [record],
        totals: { grand: meter.grandTotal(), perModel: meter.perModel() },
      });
      expect(existsSync(written[0])).toBe(true);
    },
    240000,
  );

  // #50 — the door-alarm persona (seed 20260710 -> the door-alarm brief), the shape that exposed the
  // merge. Soft invariant: 2 sensors + 1 button must NEVER yield a silently multiplied pushbutton BOM —
  // either attribution capped the quantity, or the remainder/notes surface it on the novice's screen.
  it.skipIf(!HAS_KEY)(
    'door-alarm persona: a multiplied single-tag BOM is never silent (#50)',
    async () => {
      const meter = new UsageMeter({ budgetUsd: 0.5 });
      const client = new AnthropicLlmClient({ model: HAIKU, meter });
      const conversation = new LlmConversationModule(client);
      const interviewer = new Interviewer(client);
      const recommender = new TrivialRecommender();
      const provider = new FixtureComponentSearchProvider();
      const stateMachine = new ConversationStateMachine(client);
      const sessionDeps: InterviewSessionDeps = {
        nextTurn: (t, missing, extractionFailed) => interviewer.nextTurn(t, missing, extractionFailed),
        judge: (t) => stateMachine.judgeCompletion(t),
        generate: (t, print, prior) => generateDesign({ conversation, recommender, provider }, t, print, prior),
      };
      meter.beginConversation('door-alarm');
      const record = await runAdversaryConversation(1, 20260710, {
        sessionDeps,
        hobbyist: new AnthropicLlmClient({ model: HAIKU, meter }),
        judgeClient: new AnthropicLlmClient({ model: HAIKU, meter }),
        maxUserTurns: 8,
      });

      expect(record.persona.brief.id).toBe('door-alarm'); // the seed pins the brief
      expect(OUTCOMES).toContain(record.outcome);
      if (record.renderedArtifact !== undefined) {
        const m = /(\d+)× TS-1187A-B/.exec(record.renderedArtifact);
        const silentMultiplied =
          m !== null &&
          Number(m[1]) >= 3 &&
          !record.renderedArtifact.includes('unattributed') &&
          !record.renderedArtifact.includes('Design notes: ');
        expect(silentMultiplied, 'a multiplied pushbutton BOM rendered with no attribution surface').toBe(false);
      }
    },
    240000,
  );
});
