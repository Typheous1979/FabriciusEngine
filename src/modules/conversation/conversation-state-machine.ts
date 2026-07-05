// ConversationStateMachine — the deterministic control-flow of the design dialogue, kept DISTINCT
// from extraction (conversation-module.ts). It tracks conversation state, fires component-search tool
// calls when a need is expressed, and detects termination — all as a pure function of a frozen
// transcript (ADR-0005), so it is asserted structurally by equality/containment, never by a judge.
//
// Detector status: NEED detection remains the M1 keyword stand-in (out of #39's scope). COMPLETION detection
// is now the LLM judgment (#39): judgeCompletion below makes one small structured call per user turn — done
// (finish signaled) + sufficient (adequate to design from) + missing — replacing the keyword phrase list a
// regex could never make semantic ("that works" answering a sub-question vs. ending the design are identical
// strings). run() stays PURE (no LLM) and keeps the state/transition/termination/tool-call CONTRACT; its
// completion check is only the deterministic OVERRIDE (exact "generate it"), which also bypasses the LLM in
// judgeCompletion and survives an LLM outage. No recommendation-quality logic lives here.

import type { Transcript, TranscriptTurn } from './conversation-module';
import type { LlmClient } from '../../shared/llm/llm-client';
import { BudgetExceededError } from '../../shared/llm/usage-meter';
import { isCompletionJudgment, type CompletionJudgment } from '../../shared/models';
import { buildCompletionJudgmentPrompt } from './completion-judgment';

export type ConversationState = 'gathering' | 'ready' | 'complete';

export interface ComponentSearchToolCall {
  kind: 'component-search';
  query: string;
}

export interface ConversationStep {
  turnIndex: number;
  role: TranscriptTurn['role'];
  state: ConversationState; // state AFTER processing this turn
  toolCalls: ComponentSearchToolCall[]; // calls fired on this turn
}

export interface ConversationTrace {
  steps: ConversationStep[];
  states: ConversationState[]; // state after each turn, in order
  toolCalls: ComponentSearchToolCall[]; // all fired, in order
  finalState: ConversationState;
  terminated: boolean; // explicit deterministic override seen (LLM-judged completion lives in judgeCompletion)
}

// Component needs -> the search query they fire. Intentionally small for M1 (matches the fixture
// archetypes); unmatched intents simply fire nothing (sparsity is first-class).
const NEED_PATTERNS: { re: RegExp; query: string }[] = [
  { re: /\btemperature\b/i, query: 'temperature' },
  { re: /\bhumidity\b/i, query: 'humidity' },
  { re: /\b(?:led|indicator)\b/i, query: 'led' },
  { re: /\besp32\b/i, query: 'esp32' },
  { re: /\bresistor\b/i, query: 'resistor' },
  { re: /\bmotor\b/i, query: 'motor' },
  { re: /\bbutton\b/i, query: 'button' },
  { re: /\brelay\b/i, query: 'relay' },
  { re: /\bdisplay\b/i, query: 'display' },
];

// #39: the ONLY remaining completion regex — the explicit deterministic OVERRIDE. The interviewer prompt
// tells the user to "type exactly: generate it", and an explicit command must complete deterministically even
// during an LLM outage. The former 13-phrase list is REMOVED: whether an affirmation ends the design or just
// answers a sub-question is judged in context by judgeCompletion (the LLM), not by phrase matching.
const COMPLETION_OVERRIDE_RE = /^generate it$/i;

/** Detect component needs in a turn, returned as queries ordered by first appearance, deduped. */
function detectNeeds(content: string): string[] {
  const hits: { query: string; index: number }[] = [];
  for (const { re, query } of NEED_PATTERNS) {
    const m = re.exec(content);
    if (m) {
      hits.push({ query, index: m.index });
    }
  }
  hits.sort((a, b) => a.index - b.index);
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const hit of hits) {
    if (!seen.has(hit.query)) {
      seen.add(hit.query);
      ordered.push(hit.query);
    }
  }
  return ordered;
}

function isCompletionOverride(content: string): boolean {
  // The #38/#40 essential-message normalization is retained: trim surrounding whitespace and punctuation
  // (so "Generate it!" / "generate it." still override) then require the anchored full-string match. Only
  // LEADING/TRAILING punctuation is stripped.
  const essential = content.trim().replace(/^[\s\p{P}]+|[\s\p{P}]+$/gu, '');
  return COMPLETION_OVERRIDE_RE.test(essential);
}

export class ConversationStateMachine {
  /** The client powering judgeCompletion (#39), injected like LlmConversationModule's. OPTIONAL: without it,
   *  run() is unaffected and judgeCompletion degrades to deterministic-only (override or not-done). */
  constructor(private readonly llm?: LlmClient) {}

  /**
   * The per-turn completion + sufficiency judgment (#39). Precedence:
   *  1. The final user turn matches the deterministic override (exact "generate it") ->
   *     {done, sufficient} with NO LLM call — the explicit command is absolute, even during an LLM outage.
   *  2. No client -> {done:false, sufficient:false} (deterministic-only; never falsely completes).
   *  3. One small structured judgment call, defensively narrowed.
   *  4. ANY error or malformed result -> {done:false, sufficient:false} — a judgment failure must never
   *     terminate, strand, or crash the interview (the /done + "generate it" escape hatches stay live).
   */
  async judgeCompletion(transcript: Transcript): Promise<CompletionJudgment> {
    const last = transcript.turns[transcript.turns.length - 1];
    if (last !== undefined && last.role === 'user' && isCompletionOverride(last.content)) {
      return { done: true, sufficient: true };
    }
    if (!this.llm) {
      return { done: false, sufficient: false };
    }
    try {
      const raw: unknown = await this.llm.extractStructured<unknown>(
        buildCompletionJudgmentPrompt(transcript),
        'CompletionJudgment',
      );
      return isCompletionJudgment(raw) ? raw : { done: false, sufficient: false };
    } catch (err) {
      // M7 Layer 3: the hard dollar cap is the ONE error that must escape this swallow — rebranded as
      // "not done" it would let a metered driver keep paying for judgments forever.
      if (err instanceof BudgetExceededError) throw err;
      return { done: false, sufficient: false };
    }
  }

  /** Run the deterministic state machine over a frozen transcript. Pure: no LLM, no network. */
  run(transcript: Transcript): ConversationTrace {
    let state: ConversationState = 'gathering';
    const steps: ConversationStep[] = [];
    const allCalls: ComponentSearchToolCall[] = [];

    transcript.turns.forEach((turn, turnIndex) => {
      let toolCalls: ComponentSearchToolCall[] = [];

      // Only user turns drive transitions / firing; 'complete' is absorbing (no further effects).
      if (turn.role === 'user' && state !== 'complete') {
        toolCalls = detectNeeds(turn.content).map(
          (query): ComponentSearchToolCall => ({ kind: 'component-search', query }),
        );
        if (toolCalls.length > 0 && state === 'gathering') {
          state = 'ready';
        }
        if (isCompletionOverride(turn.content)) {
          state = 'complete';
        }
      }

      steps.push({ turnIndex, role: turn.role, state, toolCalls });
      allCalls.push(...toolCalls);
    });

    const states = steps.map((s) => s.state);
    const finalState: ConversationState = states.length > 0 ? states[states.length - 1] : 'gathering';
    return {
      steps,
      states,
      toolCalls: allCalls,
      finalState,
      terminated: finalState === 'complete',
    };
  }
}
