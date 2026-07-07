// TriageVerdict (M7 Layer 4, Increment A) — the verifier pass's structured result: the mechanized
// version of the operator's hand triage. The verifier AUDITS the judge's verdict (which travels in as
// input — it never re-judges blind, operator-ratified) and rules on it PER DISCREPANCY: findings, not
// conversations, are the unit the digest headline counts, the queue drafts from, and the ledger keys
// on. (The first attended run proved the conversation-level bucket swallows: conv 4 carried two judge
// misclassifications AND a confirmed silent defect — one bucket could only say "judge-error", and the
// confirmed defect reached nothing mechanical.)
// INTERNAL like CompletionJudgment/AdversaryVerdict: not part of the Requirements contract, never
// persisted as a product artifact, never ajv-validated (the forced-tool schema constrains the model;
// the verifier narrows defensively). Lives in shared/models because shared/llm registers the schema and
// must not reach up into src/adversary (the established layering rule).

export const TRIAGE_BUCKETS = ['honest-limitation', 'silent-defect', 'judge-error'] as const;
export type TriageBucket = (typeof TRIAGE_BUCKETS)[number];

export interface TriageFinding {
  /**
   * The three ratified rules, applied per judge discrepancy:
   * honest-limitation — this discrepancy names a real gap the screen itself declares;
   * silent-defect     — this discrepancy names a real gap the screen hides (the act-now class);
   * judge-error       — this discrepancy's claim is contradicted by the transcript or the artifact
   *                     (including calling a screen-declared limitation silent).
   */
  bucket: TriageBucket;
  /** What the finding concerns — mirrors the judge discrepancy's `item`. */
  item: string;
  reasoning: string;
  /** Verbatim quotes from the transcript / artifact / judge verdict grounding the bucket. */
  evidenceQuotes: string[];
}

export interface TriageVerdict {
  /**
   * One finding per judge discrepancy audited. EMPTY is the CANARY all-clear (ratified Increment A):
   * the sampled fulfilled:true pass was deserved and the audit found nothing hidden. A FLAGGED
   * (non-canary) conversation must carry >= 1 finding — that arity rule is enforced in
   * verifyConversation, where canary context exists, not here (the schema stays structural).
   * On the canary, any silent-defect/judge-error finding is a canary catch — calibration signal
   * ONLY, never proposals (operator-ratified).
   */
  findings: TriageFinding[];
}

export const triageVerdictSchema = {
  $id: 'fabricius:triage-verdict',
  type: 'object',
  additionalProperties: false,
  required: ['findings'],
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['bucket', 'item', 'reasoning', 'evidenceQuotes'],
        properties: {
          bucket: { enum: [...TRIAGE_BUCKETS] },
          item: { type: 'string' },
          reasoning: { type: 'string' },
          evidenceQuotes: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
};

function isTriageFinding(v: unknown): v is TriageFinding {
  if (v === null || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.bucket === 'string' &&
    (TRIAGE_BUCKETS as readonly string[]).includes(o.bucket) &&
    typeof o.item === 'string' &&
    typeof o.reasoning === 'string' &&
    Array.isArray(o.evidenceQuotes) &&
    o.evidenceQuotes.every((q) => typeof q === 'string')
  );
}

/** Defensive narrowing for the raw verifier result (unknown -> TriageVerdict). Accepts the empty
 *  findings form (the canary all-clear) — the flagged-conversation arity rule lives upstream. */
export function isTriageVerdict(v: unknown): v is TriageVerdict {
  if (v === null || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return Array.isArray(o.findings) && o.findings.every(isTriageFinding);
}
