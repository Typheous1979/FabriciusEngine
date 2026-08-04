// CompletionJudgment — the INTERNAL result of the per-turn completion + sufficiency judgment (#39). This is
// deliberately NOT part of the Requirements contract: it is never persisted, never scored by the evals, and
// not wired into the ajv validators (validate.ts) — the forced-tool input_schema constrains the model at the
// API layer, and ConversationStateMachine.judgeCompletion narrows the raw result via isCompletionJudgment
// (any malformed shape takes the same failure path as an API error: keep interviewing, never falsely
// complete). It lives in shared/models rather than modules/conversation for LAYERING: shared/llm registers
// this schema in SCHEMA_BY_NAME (the same anti-drift referential-identity story as requirementsSchema) and
// must not reach up into modules/.

import { DECISION_KINDS, type DecisionRecord } from './conversation-decisions';

export interface CompletionJudgment {
  /** The user signaled they are finished describing the project. */
  done: boolean;
  /** The conversation pins down enough (MCU, peripherals + interfaces, power) to design from. */
  sufficient: boolean;
  /** When not sufficient: a brief plain-language summary of what is still missing. */
  missing?: string;
  /** The per-turn decision-continuity DELTA (feat/conversation-efficiency): new or changed
   *  decisions, proposals, rejections, constraints, contradictions — merged deterministically by
   *  src/modules/conversation/decision-ledger.ts. Optional and back-compatible: absent means "no
   *  change". Malformed entries are dropped by sanitizeDecisionRecords, never fail the judgment. */
  decisions?: DecisionRecord[];
}

export const completionJudgmentSchema = {
  $id: 'fabricius:completion-judgment',
  type: 'object',
  additionalProperties: false,
  required: ['done', 'sufficient'],
  properties: {
    done: { type: 'boolean' },
    sufficient: { type: 'boolean' },
    missing: { type: 'string' },
    decisions: {
      type: 'array',
      maxItems: 12,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['topic', 'kind', 'detail'],
        properties: {
          topic: { type: 'string', minLength: 1 },
          kind: { enum: [...DECISION_KINDS] },
          detail: { type: 'string', minLength: 1 },
        },
      },
    },
  },
};

/** Defensive narrowing for the raw judgment result (unknown -> CompletionJudgment). A malformed
 *  `decisions` array does NOT fail the judgment — the consumer sanitizes it per-entry. */
export function isCompletionJudgment(v: unknown): v is CompletionJudgment {
  if (v === null || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.done === 'boolean' &&
    typeof o.sufficient === 'boolean' &&
    (o.missing === undefined || typeof o.missing === 'string') &&
    (o.decisions === undefined || Array.isArray(o.decisions))
  );
}
