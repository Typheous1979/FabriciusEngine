// DecisionRecord — the smallest structured representation of conversation decision-continuity
// (feat/conversation-efficiency). BROWSER-CARRIED like the rest of ContinuationState: no server
// session, no mutable global state — the records ride in every request and are re-validated on
// arrival (src/api/contract.ts). The per-turn DELTA is produced by the completion judgment (the one
// structured call that already runs every turn — no new provider call), and the MERGE is pure code
// (src/modules/conversation/decision-ledger.ts): corrections supersede, proposals never override
// the person, refusals stay binding.
//
// Layering: shared/models so the CompletionJudgment schema (registered in shared/llm) and the API
// contract can both reference it without reaching upward.

export const DECISION_KINDS = [
  /** A choice the person stated or accepted — the current requirement for its topic. */
  'decision',
  /** An assistant suggestion the person has NOT yet accepted. A proposal is not a fact. */
  'proposal',
  /** A suggestion the person declined — remembered so it is never re-suggested. */
  'rejection',
  /** An explicit refusal or restriction ("do not use a regulator", "no audio") — BINDING. */
  'constraint',
  /** The person's statements conflict; ONE targeted clarification is required before finishing. */
  'contradiction',
  /** The topic HAS been put to the person this interview and awaits their answer (asked-once). */
  'asked',
  /** Asked AND answered without resolution — "I don't know", "you pick", an incomplete answer.
   *  The gap is recorded honestly and the question is NEVER repeated; only new information the
   *  person volunteers later can change it. This is what keeps an unobtainable fact from
   *  deadlocking an interview (the adversary turn-cap class). */
  'unresolved',
] as const;

export type DecisionKind = (typeof DECISION_KINDS)[number];

export interface DecisionRecord {
  /** Short lowercase plain-words subject, e.g. "display", "power source", "audio". */
  topic: string;
  kind: DecisionKind;
  /** Plain words, keeping the person's own wording where possible. */
  detail: string;
}

/** Carried-state bounds (validated in the API contract): enough for any real interview, small
 *  enough that the state can never balloon. */
export const MAX_DECISIONS = 40;
export const MAX_DECISION_TEXT_CHARS = 300;

export function isDecisionRecord(v: unknown): v is DecisionRecord {
  if (v === null || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.topic === 'string' &&
    o.topic.length > 0 &&
    o.topic.length <= MAX_DECISION_TEXT_CHARS &&
    typeof o.detail === 'string' &&
    o.detail.length > 0 &&
    o.detail.length <= MAX_DECISION_TEXT_CHARS &&
    typeof o.kind === 'string' &&
    (DECISION_KINDS as readonly string[]).includes(o.kind)
  );
}

/** Narrow an unknown array to the valid records ONLY — a malformed delta entry is dropped, never
 *  allowed to fail the judgment it rode in on. */
export function sanitizeDecisionRecords(v: unknown): DecisionRecord[] {
  if (!Array.isArray(v)) return [];
  return v.filter(isDecisionRecord).slice(0, MAX_DECISIONS);
}
