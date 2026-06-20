// ConversationStateMachine — the deterministic control-flow of the design dialogue, kept DISTINCT
// from extraction (conversation-module.ts). It tracks conversation state, fires component-search tool
// calls when a need is expressed, and detects termination — all as a pure function of a frozen
// transcript (ADR-0005), so it is asserted structurally by equality/containment, never by a judge.
//
// M1 scope: the signal detectors (need / completion) are deterministic keyword matchers — the M1
// stand-in for LLM-driven classification. M3 replaces the DETECTORS with the LLM while keeping this
// state/transition/termination/tool-call CONTRACT stable. No recommendation-quality logic lives here.

import type { Transcript, TranscriptTurn } from './conversation-module';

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
  terminated: boolean; // reached the terminal 'complete' state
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

// Phrases by which the operator signals the dialogue is finished (-> terminal 'complete').
const COMPLETION_RE =
  /\b(that'?s all|that works|looks good|sounds good|go ahead|build it|ship it|generate it|finalize|all set|i'?m done|we'?re done|that'?s it)\b/i;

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

function isCompletionSignal(content: string): boolean {
  return COMPLETION_RE.test(content);
}

export class ConversationStateMachine {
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
        if (isCompletionSignal(turn.content)) {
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
