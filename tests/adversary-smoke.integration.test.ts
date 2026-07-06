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
import { generateDesign, type InterviewSessionDeps, type SessionOutcome } from '../src/cli/interview-session';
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
        maxUserTurns: 6,
      });
      record.usage = meter.conversationTotal('smoke');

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
});
