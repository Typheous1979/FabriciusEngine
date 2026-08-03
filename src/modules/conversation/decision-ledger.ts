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
    // A contradiction QUESTIONS its topic — it never evicts the standing decision or constraint
    // (operator live review: a falsely-reported contradiction must be droppable with the accepted
    // decision intact). It replaces only prior contradictions; everything else replaces same-topic.
    const evicted =
      record.kind === 'contradiction'
        ? existing.filter((d) => d.kind === 'contradiction')
        : existing;
    for (const old of evicted) {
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

/** Generic words that never identify a choice on their own — excluded from reaffirmation matching. */
const GENERIC_TOKENS = new Set([
  'the', 'and', 'for', 'with', 'use', 'using', 'instead', 'actually', 'please',
  'display', 'module', 'board', 'part', 'sensor', 'screen', 'one', 'inch', 'small', 'that',
]);

const significantTokens = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^a-z0-9×x]+/)
    .filter((t) => t.length >= 3 && !GENERIC_TOKENS.has(t));

/**
 * Deterministic REAFFIRMATION (operator live review, defect 1): a message shaped
 * "<accepted thing> instead of <alternative>" (or "rather than") — where the text BEFORE the pivot
 * names the topic's CURRENT accepted decision — reaffirms that decision. Any contradiction the
 * judge reported for that topic is dropped (it was a misreading, not a genuine conflict), and the
 * alternative is recorded as REJECTED so it is never re-suggested. A message whose accepted choice
 * appears only AFTER the pivot (a genuine switch away from it) fires nothing — the judge's
 * ordinary decision delta handles the correction.
 */
export function resolveReaffirmations(
  decisions: readonly DecisionRecord[],
  lastUserMessage: string,
): DecisionRecord[] {
  const pivot = /\b(?:instead of|rather than)\b/i.exec(lastUserMessage);
  if (pivot === null) return [...decisions];
  const before = lastUserMessage.slice(0, pivot.index).toLowerCase();
  const after = lastUserMessage
    .slice(pivot.index + pivot[0].length)
    .replace(/^\s*(the|an|a)\s+/i, '')
    .replace(/[.!?\s]+$/, '')
    .trim();

  const reaffirmed = new Map<string, DecisionRecord>();
  for (const d of decisions) {
    if (d.kind === 'decision' && significantTokens(d.detail).some((t) => before.includes(t))) {
      reaffirmed.set(topicKey(d.topic), d);
    }
  }
  if (reaffirmed.size === 0) return [...decisions];

  const out = decisions.filter(
    (d) => !(d.kind === 'contradiction' && reaffirmed.has(topicKey(d.topic))),
  );
  for (const [key, d] of reaffirmed) {
    if (
      after !== '' &&
      !out.some((r) => r.kind === 'rejection' && topicKey(r.topic) === key && r.detail === after)
    ) {
      out.push({ topic: d.topic, kind: 'rejection', detail: after });
    }
  }
  return out;
}

/**
 * Evidence-bearing controller references (operator live review, defect 2): an explicit
 * family-plus-pin mention — "ESP32 VDD", "Pico VSYS", "Arduino VIN" — settles the controller
 * FAMILY even when no exact module was named. A bare family word without a pin infers nothing,
 * and an existing decision already naming that family (e.g. the exact module) is never downgraded.
 */
const FAMILY_PIN_REFERENCES: { pattern: RegExp; keyword: string; detail: string }[] = [
  {
    pattern: /\besp32(?:'s)?\s+(?:vdd|3v3|vin|en\b|gpio)/i,
    keyword: 'esp32',
    detail: 'ESP32 family (exact board or module not yet named)',
  },
  {
    pattern: /\bpico(?:'s)?\s+(?:vsys|vbus|3v3|gpio)/i,
    keyword: 'pico',
    detail: 'Raspberry Pi Pico family (exact board or module not yet named)',
  },
  {
    pattern: /\barduino(?:'s)?\s+(?:vin|5v|gpio)/i,
    keyword: 'arduino',
    detail: 'Arduino family (exact board or module not yet named)',
  },
];

export function inferredFamilyDecisions(
  lastUserMessage: string,
  current: readonly DecisionRecord[],
): DecisionRecord[] {
  for (const ref of FAMILY_PIN_REFERENCES) {
    if (!ref.pattern.test(lastUserMessage)) continue;
    const alreadySettled = current.some(
      (d) =>
        d.kind === 'decision' &&
        topicKey(d.topic) === 'microcontroller' &&
        d.detail.toLowerCase().includes(ref.keyword),
    );
    if (alreadySettled) return [];
    return [{ topic: 'microcontroller', kind: 'decision', detail: ref.detail }];
  }
  return [];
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
