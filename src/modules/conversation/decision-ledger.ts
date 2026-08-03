// The decision ledger — PURE deterministic operations over DecisionRecord[] (no LLM, no IO).
// The completion judgment reports per-turn DELTAS; this module owns what they mean:
//   - mergeDecisions: corrections supersede (same-topic replace), proposals never override the
//     person, rejections retire proposals, a decision resolves its topic's contradiction;
//   - resolveAffirmations: a bare "yes"/"sounds good"/"use your recommendation" accepts the MOST
//     RECENT pending proposal — deterministically, so acceptance never depends on model behavior;
//   - renderDecisionLedger: the one rendering both prompts consume, so the interviewer and the
//     extractor can never disagree about what is settled.
// Only the CURRENT state is carried; superseded values live in the transcript, which is the
// correction history of record.

import type { DecisionRecord } from '../../shared/models/conversation-decisions';

const topicKey = (topic: string): string => topic.trim().toLowerCase();

/**
 * Bare-agreement phrases that accept the most recent pending proposal. Anchored: "yes but…" or any
 * substantive continuation is NOT an affirmation (the judgment handles those as ordinary deltas).
 */
export const AFFIRMATION_RE =
  /^\s*(yes|yep|yeah|ok(ay)?|sure|sounds good|that works|works for me|perfect|great|do that|go ahead|use your recommendation|go with your recommendation|your call|you pick)\s*[.!]?\s*$/i;

/**
 * Merge a per-turn delta into the carried ledger. Rules, in order, per delta record:
 *   - 'proposal' never replaces an existing same-topic 'decision' or 'constraint' (the person's
 *     word outranks the assistant's suggestion) — it is dropped;
 *   - every other kind REPLACES all existing same-topic records ('decision' supersedes a prior
 *     decision, constraint, proposal, or contradiction — the person's latest word wins;
 *     'rejection' retires the pending same-topic proposal and is remembered;
 *     'constraint' and 'contradiction' likewise take over their topic);
 *   - exact duplicates collapse.
 */
export function mergeDecisions(
  prior: readonly DecisionRecord[],
  delta: readonly DecisionRecord[],
): DecisionRecord[] {
  const merged: DecisionRecord[] = [...prior];
  for (const record of delta) {
    const key = topicKey(record.topic);
    const existing = merged.filter((d) => topicKey(d.topic) === key);
    if (record.kind === 'proposal') {
      const outranked = existing.some((d) => d.kind === 'decision' || d.kind === 'constraint');
      if (outranked) continue;
    }
    for (const old of existing) {
      merged.splice(merged.indexOf(old), 1);
    }
    merged.push({ topic: record.topic, kind: record.kind, detail: record.detail });
  }
  return merged;
}

/**
 * Deterministic acceptance: when the person's last message is a bare affirmation and a proposal is
 * pending, the MOST RECENT proposal becomes a decision. Pure and idempotent; no model in the loop.
 */
export function resolveAffirmations(
  decisions: readonly DecisionRecord[],
  lastUserMessage: string,
): DecisionRecord[] {
  if (!AFFIRMATION_RE.test(lastUserMessage)) return [...decisions];
  const lastProposalIndex = decisions.reduce(
    (found, d, i) => (d.kind === 'proposal' ? i : found),
    -1,
  );
  if (lastProposalIndex === -1) return [...decisions];
  return decisions.map((d, i) =>
    i === lastProposalIndex ? { topic: d.topic, kind: 'decision', detail: d.detail } : d,
  );
}

/** The contradictions still standing — each one blocks ready-for-review until a same-topic
 *  decision resolves it (mergeDecisions removes it then). */
export function activeContradictions(decisions: readonly DecisionRecord[]): DecisionRecord[] {
  return decisions.filter((d) => d.kind === 'contradiction');
}

const LEDGER_LABEL: Record<DecisionRecord['kind'], string> = {
  decision: 'Decided',
  proposal: 'Awaiting confirmation (proposal)',
  rejection: 'Rejected by the person',
  constraint: 'Constraint (BINDING)',
  contradiction: 'CONTRADICTION (clarify before finishing)',
};

/**
 * The ledger block both prompts consume. Deterministic ordering: constraints, then decisions, then
 * contradictions, then proposals, then rejections — the binding facts first.
 */
export function renderDecisionLedger(decisions: readonly DecisionRecord[]): string {
  if (decisions.length === 0) return '';
  const order: DecisionRecord['kind'][] = [
    'constraint',
    'decision',
    'contradiction',
    'proposal',
    'rejection',
  ];
  const lines = order.flatMap((kind) =>
    decisions
      .filter((d) => d.kind === kind)
      .map((d) => `- ${LEDGER_LABEL[d.kind]}: ${d.topic} — ${d.detail}`),
  );
  return `Conversation ledger (deterministic record of this interview — obey it):
${lines.join('\n')}
Ledger semantics: decided items and BINDING constraints are settled — do not ask about them again unless the person changes them. A bare "yes"/"sounds good"/"use your recommendation" accepts the most recent proposal. Never re-suggest a rejected option.`;
}
