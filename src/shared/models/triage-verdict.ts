// TriageVerdict (M7 Layer 4) — the verifier pass's structured result: the mechanized version of the
// operator's hand triage. The verifier AUDITS the judge's verdict (which travels in as input — it never
// re-judges blind, operator-ratified) and buckets the conversation the way the triage nights did.
// INTERNAL like CompletionJudgment/AdversaryVerdict: not part of the Requirements contract, never
// persisted as a product artifact, never ajv-validated (the forced-tool schema constrains the model;
// the verifier narrows defensively). Lives in shared/models because shared/llm registers the schema and
// must not reach up into src/adversary (the established layering rule).

export const TRIAGE_BUCKETS = ['honest-limitation', 'silent-defect', 'judge-error'] as const;
export type TriageBucket = (typeof TRIAGE_BUCKETS)[number];

export interface TriageVerdict {
  /**
   * honest-limitation — a real gap, surfaced on the screen (vocabulary/catalog evidence, never a bug);
   * silent-defect     — a real gap the screen hides (the act-now class);
   * judge-error       — the judge's verdict contradicts the transcript or the artifact.
   * On the CANARY (the sampled fulfilled:true): honest-limitation = the pass was deserved; the other two
   * are canary catches — calibration signal ONLY, never proposals (operator-ratified).
   */
  bucket: TriageBucket;
  reasoning: string;
  /** Verbatim quotes from the transcript / artifact / judge verdict grounding the bucket. */
  evidenceQuotes: string[];
}

export const triageVerdictSchema = {
  $id: 'fabricius:triage-verdict',
  type: 'object',
  additionalProperties: false,
  required: ['bucket', 'reasoning', 'evidenceQuotes'],
  properties: {
    bucket: { enum: [...TRIAGE_BUCKETS] },
    reasoning: { type: 'string' },
    evidenceQuotes: { type: 'array', items: { type: 'string' } },
  },
};

/** Defensive narrowing for the raw verifier result (unknown -> TriageVerdict). */
export function isTriageVerdict(v: unknown): v is TriageVerdict {
  if (v === null || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.bucket === 'string' &&
    (TRIAGE_BUCKETS as readonly string[]).includes(o.bucket) &&
    typeof o.reasoning === 'string' &&
    Array.isArray(o.evidenceQuotes) &&
    o.evidenceQuotes.every((q) => typeof q === 'string')
  );
}
