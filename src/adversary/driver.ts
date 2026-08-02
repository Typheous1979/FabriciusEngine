// M7 Layer 3 — one adversary conversation: a seeded persona (an LLM hobbyist) drives the PRODUCTION
// interview session through the injectable io seam, the result is judged, and everything is captured
// as a ConversationRecord. The system under test is never substituted — the production deps arrive
// wired exactly as npm run cli wires them; this driver only WRAPS them to capture the session's live
// transcript reference (the hobbyist must see the dialogue so far; capturing the real object beats
// re-parsing printed output).

import {
  runInterviewSession,
  type InterviewSessionDeps,
  type SessionOutcome,
} from '../application/interview-session';
import type { Transcript, TranscriptTurn } from '../modules/conversation/conversation-module';
import type { LlmClient } from '../shared/llm/llm-client';
import { BudgetExceededError, type UsageSlice } from '../shared/llm/usage-meter';
import type { AdversaryVerdict, Requirements, TriageVerdict } from '../shared/models';
import { buildHobbyistPrompt, buildPersona, type PersonaConfig } from './personas';
import { judgeConversation } from './judge';
import { verifyConversation } from './verifier';

export interface AdversaryConversationDeps {
  /** The production session deps, wired exactly as interview.ts wires them (never substituted). */
  sessionDeps: InterviewSessionDeps;
  /** The hobbyist role — any LlmClient (an Ollama client slots in with zero driver change). */
  hobbyist: LlmClient;
  /** The judge role — one structured verdict call per conversation. */
  judgeClient: LlmClient;
  /** M7 Layer 4: the verifier role — audits the judge's verdict on fulfilled:false conversations only
   *  (the run-level canary goes through verifyRecord separately). Absent = no verification pass. */
  verifier?: LlmClient;
  maxUserTurns: number;
}

export interface ConversationRecord {
  index: number;
  personaSeed: number;
  persona: PersonaConfig;
  outcome: SessionOutcome;
  /** The full transcript — captured verbatim because model output is not replayable. */
  turns: TranscriptTurn[];
  /** Every line the session showed the "user" (recovery messages, renders, the injection marker). */
  said: string[];
  extractedRequirements?: Requirements;
  renderedArtifact?: string;
  /** The #47/#49 recovery FIRED (operator-ratified: a finding, not plumbing) — the rejected values. */
  failedExtractionValues?: string[];
  verdict: AdversaryVerdict | null;
  /** Set when the judge call itself failed (malformed verdict, API error) — recorded, never a crash. */
  judgeError?: string;
  /** Set when judging was deliberately skipped (a budget-stopped conversation is never judged — a judge
   *  call would spend past the cap). */
  judgeSkipped?: 'budget-stopped';
  /** M7 Layer 4: the verifier pass's bucket (null = attempted and failed; absent = never attempted). */
  triage?: TriageVerdict | null;
  /** Set when the verifier call failed ('budget' for the cap) — recorded, never a crash. */
  triageError?: string;
  /** True on the run-level sampled fulfilled:true conversation — its triage is CALIBRATION SIGNAL ONLY
   *  (operator-ratified: canary disagreement never feeds proposals). */
  canary?: boolean;
  /** Attached by the CLI from the meter's per-conversation bucket. */
  usage?: UsageSlice;
}

/** Verify one record (used by the driver for flagged conversations and by the CLI for the run-level
 *  canary). Mutates the record: triage / triageError / canary. Never throws. */
export async function verifyRecord(verifier: LlmClient, record: ConversationRecord, canary: boolean): Promise<void> {
  if (record.verdict === null) {
    return; // nothing to audit — the verifier audits a verdict, it does not re-judge blind
  }
  if (canary) {
    record.canary = true;
  }
  try {
    record.triage = await verifyConversation(verifier, {
      brief: record.persona.brief,
      transcript: { turns: record.turns },
      renderedArtifact: record.renderedArtifact,
      judgeVerdict: record.verdict,
      canary,
    });
  } catch (err) {
    record.triage = null;
    record.triageError = err instanceof BudgetExceededError ? 'budget' : String(err instanceof Error ? err.message : err);
  }
}

export async function runAdversaryConversation(
  index: number,
  seed: number,
  deps: AdversaryConversationDeps,
  /** Increment B Part D: a fixed persona (the designed-to-pass canary conversation) instead of the
   *  seed-derived one. The conversation is otherwise IDENTICAL — judged, verified, booked normally. */
  personaOverride?: PersonaConfig,
): Promise<ConversationRecord> {
  const persona = personaOverride ?? buildPersona(seed);

  // Capture the session's LIVE transcript reference: every dep receives it, and the session mutates it
  // in place — so after the opening nextTurn (which precedes the first ask), `live` is always current.
  let live: Transcript = { turns: [] };
  const wrapped: InterviewSessionDeps = {
    nextTurn: (t, missing, extractionFailed) => {
      live = t;
      return deps.sessionDeps.nextTurn(t, missing, extractionFailed);
    },
    judge: (t) => {
      live = t;
      return deps.sessionDeps.judge(t);
    },
    generate: (t, print, priorInvalidTags) => {
      live = t;
      return deps.sessionDeps.generate(t, print, priorInvalidTags);
    },
  };

  const said: string[] = [];
  const io = {
    ask: async (): Promise<string> => {
      const reply = (await deps.hobbyist.complete(buildHobbyistPrompt(persona, live))).trim();
      // An empty reply would make the session re-prompt forever — a paid infinite loop. Substitute a
      // visible placeholder turn instead; the judge sees it for what it is.
      return reply === '' ? '(no answer)' : reply;
    },
    say: (line: string): void => {
      said.push(line);
    },
  };

  const result = await runInterviewSession(wrapped, io, { maxUserTurns: deps.maxUserTurns });

  const record: ConversationRecord = {
    index,
    personaSeed: seed,
    persona,
    outcome: result.outcome,
    turns: result.transcript.turns,
    said,
    extractedRequirements: result.extractedRequirements,
    renderedArtifact: result.renderedArtifact,
    failedExtractionValues: result.failedExtractionValues,
    verdict: null,
  };

  if (result.outcome === 'budget-stopped') {
    record.judgeSkipped = 'budget-stopped';
    return record;
  }

  try {
    record.verdict = await judgeConversation(deps.judgeClient, {
      brief: persona.brief,
      transcript: result.transcript,
      extractedRequirements: result.extractedRequirements,
      renderedArtifact: result.renderedArtifact,
    });
  } catch (err) {
    // The judge failing (including its own call crossing the budget) is a recorded fact, not a crash —
    // the conversation's capture is still evidence for Layer 4.
    record.judgeError = err instanceof BudgetExceededError ? 'budget' : String(err instanceof Error ? err.message : err);
  }

  // M7 Layer 4: the verifier pass — flagged conversations only (fulfilled:false); passes are sampled
  // run-level by the CLI's canary. Budget-stopped never reaches here with a verdict, so the cap
  // discipline holds by construction.
  if (deps.verifier !== undefined && record.verdict !== null && record.verdict.fulfilled === false) {
    await verifyRecord(deps.verifier, record, false);
  }
  return record;
}
