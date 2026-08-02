// M7 Layer 3 — the attended adversary run: `npm run adversary`. NOT in CI, never a gate — CI stays
// hermetic (this file sits outside the vitest glob, like src/cli/interview.ts; the key comes from
// ANTHROPIC_API_KEY exactly as the CLI reads it, and is never logged). Scheduled/unattended execution
// is a LATER operator decision, gated on the meter proving itself over attended runs.
//
// The system under test is NEVER substituted: the production stack below is constructed exactly as
// src/cli/interview.ts constructs it — same classes, one shared client, same model resolution
// (ANTHROPIC_MODEL ?? the Haiku default). The meter is observation-only on that stack; the hobbyist and
// judge are separate clients on their own models, all metered into ONE budget (the per-turn completion
// judgments included — they are the hidden multiplier).

import process from 'node:process';
import { join } from 'node:path';
import { AnthropicLlmClient } from '../shared/llm/anthropic-llm-client';
import { BudgetExceededError, UsageMeter } from '../shared/llm/usage-meter';
import { LlmConversationModule } from '../modules/conversation/conversation-module';
import { Interviewer } from '../modules/conversation/interviewer';
import { ConversationStateMachine } from '../modules/conversation/conversation-state-machine';
import { TrivialRecommender } from '../modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../modules/search/fixture-provider';
import { generateDesign, type InterviewSessionDeps } from '../application/interview-session';
import { runAdversaryConversation, verifyRecord, type ConversationRecord } from './driver';
import { CANARY_PERSONA } from './personas';
import { writeRunReport, type RunReport } from './report';
import { allPatternOccurrences, collectRunPatterns, readLedger, updateLedger, writeLedger } from './patterns';
import { draftProposals, pendingPatternKeys, readRejections, writeProposals } from './queue';

const DEFAULT_HOBBYIST_MODEL = 'claude-haiku-4-5-20251001';
const DEFAULT_JUDGE_MODEL = 'claude-sonnet-4-6';
const DEFAULT_VERIFIER_MODEL = 'claude-sonnet-4-6';

function envNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  const n = raw === undefined ? NaN : Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

async function main(): Promise<void> {
  const budgetUsd = envNumber('ADVERSARY_BUDGET_USD', 2.0);
  const conversations = envNumber('ADVERSARY_CONVERSATIONS', 10);
  const maxUserTurns = envNumber('ADVERSARY_MAX_TURNS', 24);
  // A fixed default seed: identical invocations produce identical persona CONFIGS (transcripts still
  // vary — model output is not replayable, which is why they are captured). Override for variety.
  const baseSeed = envNumber('ADVERSARY_SEED', 20260705);
  const hobbyistModel = process.env.ADVERSARY_HOBBYIST_MODEL ?? DEFAULT_HOBBYIST_MODEL;
  const judgeModel = process.env.ADVERSARY_JUDGE_MODEL ?? DEFAULT_JUDGE_MODEL;
  // M7 Layer 4: the verifier — triage-mode proved itself by hand on night one. Metered inside the SAME
  // hard budget (operator-ratified: no separate pool).
  const verifierModel = process.env.ADVERSARY_VERIFIER_MODEL ?? DEFAULT_VERIFIER_MODEL;

  const meter = new UsageMeter({ budgetUsd });

  // The production stack — wired EXACTLY as src/cli/interview.ts wires it (+ the observation-only meter).
  const client = new AnthropicLlmClient({ meter }); // reads ANTHROPIC_API_KEY + ANTHROPIC_MODEL; throws if no key
  const conversation = new LlmConversationModule(client);
  const interviewer = new Interviewer(client);
  const recommender = new TrivialRecommender();
  const provider = new FixtureComponentSearchProvider();
  const stateMachine = new ConversationStateMachine(client);
  const sessionDeps: InterviewSessionDeps = {
    nextTurn: (transcript, missing, extractionFailed) => interviewer.nextTurn(transcript, missing, extractionFailed),
    judge: (transcript) => stateMachine.judgeCompletion(transcript),
    generate: (transcript, print, priorInvalidTags) =>
      generateDesign({ conversation, recommender, provider }, transcript, print, priorInvalidTags),
  };

  const hobbyist = new AnthropicLlmClient({ model: hobbyistModel, meter });
  const judgeClient = new AnthropicLlmClient({ model: judgeModel, meter });
  const verifier = new AnthropicLlmClient({ model: verifierModel, meter });

  const startedAt = new Date().toISOString();
  const outDir = join(process.cwd(), 'reports', 'adversary', startedAt.replace(/[:.]/g, '-'));
  const ledgerPath = join(process.cwd(), 'reports', 'adversary', 'ledger.json');
  const queueDir = join(process.cwd(), 'proposals');
  console.log(
    `Fabricius adversary — production: ${client.model} · hobbyist: ${hobbyist.model} · judge: ${judgeClient.model} · verifier: ${verifier.model}`,
  );
  console.log(
    `budget $${budgetUsd.toFixed(2)} hard cap · ${conversations} conversations · ${maxUserTurns}-turn cap · base seed ${baseSeed}\n`,
  );

  const records: ConversationRecord[] = [];
  let stopReason: RunReport['stopReason'] = 'complete';
  try {
    for (let i = 0; i < conversations; i++) {
      if (!meter.withinBudget()) {
        stopReason = 'budget';
        break;
      }
      const label = `conv-${i + 1}`;
      meter.beginConversation(label);
      const record = await runAdversaryConversation(i + 1, baseSeed + i, {
        sessionDeps,
        hobbyist,
        judgeClient,
        verifier, // Layer 4: fulfilled:false conversations are triaged in-line
        maxUserTurns,
      });
      record.usage = meter.conversationTotal(label);
      records.push(record);
      const g = meter.grandTotal();
      console.log(
        `conv ${record.index}/${conversations} · ${record.persona.brief.id} (${record.persona.brief.coverage}) · ${record.outcome} · ` +
          `fulfilled: ${record.verdict?.fulfilled ?? record.judgeSkipped ?? 'judge-error'} · run spend $${g.usd.toFixed(4)}`,
      );
      if (record.outcome === 'budget-stopped') {
        stopReason = 'budget';
        break;
      }
    }
    // Increment B Part D (operator-signed): the designed-to-pass conversation — one fixed extra, after
    // the seeded loop, headroom permitting. NEVER special-cased: judged, verified-if-flagged, and booked
    // like any conversation; its only purpose is giving the canary sampler below a fulfilled:true at last.
    if (stopReason === 'complete' && meter.withinBudget()) {
      const label = `conv-${conversations + 1}-canary-brief`;
      meter.beginConversation(label);
      const record = await runAdversaryConversation(
        conversations + 1,
        CANARY_PERSONA.seed,
        { sessionDeps, hobbyist, judgeClient, verifier, maxUserTurns },
        CANARY_PERSONA,
      );
      record.usage = meter.conversationTotal(label);
      records.push(record);
      console.log(
        `conv ${record.index} (the designed-to-pass brief) · ${record.persona.brief.id} · ${record.outcome} · ` +
          `fulfilled: ${record.verdict?.fulfilled ?? record.judgeSkipped ?? 'judge-error'} · run spend $${meter.grandTotal().usd.toFixed(4)}`,
      );
      if (record.outcome === 'budget-stopped') {
        stopReason = 'budget';
      }
    }
    // Layer 4 canary: sample ONE fulfilled:true through the verifier — the rubber-stamp probe. Its
    // triage is calibration signal only (never proposals), and it is skipped entirely out of headroom.
    const canary = records.find((r) => r.verdict?.fulfilled === true);
    if (canary !== undefined && meter.withinBudget()) {
      await verifyRecord(verifier, canary, true);
    }
  } catch (err) {
    // The driver absorbs budget stops into records; one escaping anyway still gets the partial report.
    if (!(err instanceof BudgetExceededError)) throw err;
    stopReason = 'budget';
  } finally {
    // The partial-report guarantee: whatever ran is on disk, even after a mid-flight stop.
    const report: RunReport = {
      config: {
        startedAt,
        productionModel: client.model,
        hobbyistModel: hobbyist.model,
        judgeModel: judgeClient.model,
        budgetUsd,
        conversations,
        maxUserTurns,
        baseSeed,
      },
      stopReason,
      records,
      totals: { grand: meter.grandTotal(), perModel: meter.perModel() },
    };
    // Layer 4: book this run's pattern occurrences BEFORE the digest, so cross-run counts include today.
    const ledger = readLedger(ledgerPath);
    updateLedger(ledger, allPatternOccurrences(collectRunPatterns(records)), startedAt, startedAt);
    writeLedger(ledgerPath, ledger);
    const written = writeRunReport(outDir, report, ledger);
    // Layer 4: draft the proposal queue — content-keyed suppression (rejections.log ∪ pending unsigned).
    const suppressed = new Set([...readRejections(queueDir), ...pendingPatternKeys(queueDir)]);
    const proposals = draftProposals(records, startedAt, startedAt, suppressed);
    const proposalPaths = writeProposals(queueDir, proposals);
    const g = meter.grandTotal();
    console.log(
      `\n${stopReason === 'budget' ? 'STOPPED ON BUDGET' : 'complete'} · ${records.length} conversation(s) · ` +
        `spend $${g.usd.toFixed(4)}${g.estimated ? ' (estimated — unpriced volume booked $0)' : ''} · ` +
        `${g.inputTokens} in / ${g.outputTokens} out tokens · headroom $${Math.max(0, budgetUsd - g.usd).toFixed(4)}`,
    );
    console.log(`report: ${written[1]} · ${proposalPaths.length} new proposal(s) drafted (read-and-sign: proposals/)`);
  }
}

void main();
