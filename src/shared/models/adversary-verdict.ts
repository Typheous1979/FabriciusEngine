// AdversaryVerdict (M7 Layer 3) — the adversary judge's structured result: did the rendered design
// honestly reflect what the hobbyist asked for, and if not, what class of discrepancy? INTERNAL like
// CompletionJudgment: not part of the Requirements contract, never persisted as a product artifact,
// never ajv-validated (the forced-tool schema constrains the model; the judge narrows defensively via
// isAdversaryVerdict). It lives in shared/models because shared/llm registers the schema and must not
// reach up into src/adversary (the same layering rule as completion-judgment.ts).

export const DISCREPANCY_KINDS = ['omitted', 'substituted', 'count-mismatch', 'power-mismatch', 'other'] as const;
export type DiscrepancyKind = (typeof DISCREPANCY_KINDS)[number];

export interface AdversaryDiscrepancy {
  /** The discrepancy class (the flag taxonomy the digest groups by). */
  kind: DiscrepancyKind;
  /** What was affected — the requested thing, in the hobbyist's terms. */
  item: string;
  /** Why the judge flagged it — grounded in the transcript and the rendered artifact. */
  evidence: string;
}

export interface AdversaryVerdict {
  /** The novice's request is honestly reflected on the screen they saw (fulfilled or honestly declined). */
  fulfilled: boolean;
  discrepancies: AdversaryDiscrepancy[];
}

export const adversaryVerdictSchema = {
  $id: 'fabricius:adversary-verdict',
  type: 'object',
  additionalProperties: false,
  required: ['fulfilled', 'discrepancies'],
  properties: {
    fulfilled: { type: 'boolean' },
    discrepancies: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'item', 'evidence'],
        properties: {
          kind: { enum: [...DISCREPANCY_KINDS] },
          item: { type: 'string' },
          evidence: { type: 'string' },
        },
      },
    },
  },
};

/** Defensive narrowing for the raw judge result (unknown -> AdversaryVerdict). */
export function isAdversaryVerdict(v: unknown): v is AdversaryVerdict {
  if (v === null || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  if (typeof o.fulfilled !== 'boolean' || !Array.isArray(o.discrepancies)) return false;
  return o.discrepancies.every((d) => {
    if (d === null || typeof d !== 'object') return false;
    const e = d as Record<string, unknown>;
    return (
      typeof e.kind === 'string' &&
      (DISCREPANCY_KINDS as readonly string[]).includes(e.kind) &&
      typeof e.item === 'string' &&
      typeof e.evidence === 'string'
    );
  });
}
