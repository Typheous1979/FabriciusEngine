// CONVERSATIONAL PREFLIGHT (#94, first vertical slice) — the shared readiness assessment the
// interviewer consults BEFORE offering the Requirements Review handoff.
//
// It is deliberately a THIN PROJECTION of the existing deterministic gate: every verdict here
// comes from assessGenerationEligibility, the same function Requirements Review and POST
// /api/generate call. Nothing re-decides anything, so the layers cannot disagree, and the
// interviewer gains no ability to judge electrical safety on its own.
//
// What preflight adds is ROUTING information: who owns each blocker, whether the conversation can
// still act on it, and a stable fingerprint so the same unresolved blocker can never generate the
// same question twice. It designs nothing, generates nothing, mutates nothing, and its "ready"
// verdict is never authorization — Requirements Review independently re-runs the same assessment
// when it opens (tests/preflight-routing.test.ts locks that).

import type { Requirements } from '../shared/models/requirements';
import type { ComponentSearchProvider } from '../modules/search/component-search-provider';
import type { BlockerOwnership, PowerBlocker } from '../checks/power-chain';
import type { DecisionRecord } from '../shared/models/conversation-decisions';
import { isTopicExhausted } from '../modules/conversation/decision-ledger';
import { assessGenerationEligibility } from './generation-eligibility';

/** The routing statuses. Ordered worst-first for the derivation below. */
export const PREFLIGHT_STATUSES = [
  /** A deterministic conflict the DESIGN itself has: the conversation must change a constraint. */
  'design-incompatible',
  /** The person can still supply what is missing: ask ONE targeted question. */
  'conversation-action-required',
  /** Only catalog gaps remain: review may open and will state the limitation authoritatively. */
  'review-with-catalog-blockers',
  /** Nothing blocks: offer review normally (review still re-decides). */
  'ready',
] as const;
export type PreflightStatus = (typeof PREFLIGHT_STATUSES)[number];

/** How a blocker is acted on — the deterministic category, never free-text advice. */
export const REMEDIATION_CATEGORIES = [
  'supply-missing-fact',
  'resolve-contradiction',
  'change-design-constraint',
  'await-catalog-evidence',
] as const;
export type RemediationCategory = (typeof REMEDIATION_CATEGORIES)[number];

export interface PreflightBlocker {
  code: string;
  ownership: BlockerOwnership;
  /** What the blocker is about (rail, input path, capability) — from the evaluator, never invented. */
  subject?: string;
  /** The user-facing sentence, taken verbatim from the deterministic assessor. */
  explanation: string;
  remediationCategory: RemediationCategory;
  /** Stable across runs for the same condition — the loop guard's key. */
  fingerprint: string;
  /** Evidence the evaluator already produced (datasheet citation etc.), when present. */
  evidence?: string;
  /** True when this blocker was already put to the person and answered without resolution. */
  exhausted: boolean;
}

export interface PreflightResult {
  status: PreflightStatus;
  blockers: PreflightBlocker[];
  /** Whether the interviewer may offer the Requirements Review handoff now. */
  mayOfferReview: boolean;
  /** Whether generation would currently pass the gate. NEVER cached as authorization. */
  generationEligible: boolean;
}

const REMEDIATION_BY_OWNERSHIP: Record<BlockerOwnership, RemediationCategory> = {
  'conversation-resolvable': 'supply-missing-fact',
  'design-incompatible': 'change-design-constraint',
  'catalog-resolvable': 'await-catalog-evidence',
};

/** Codes whose remediation is more specific than their ownership default. */
const REMEDIATION_BY_CODE: Record<string, RemediationCategory> = {
  'interpretation-contradicted': 'resolve-contradiction',
};

/**
 * A stable, dependency-free fingerprint. Deliberately derived ONLY from the identity of the
 * condition (code + ownership + subject) — never from wording, timestamps, or ordering — so the
 * same unresolved blocker fingerprints identically across turns and runs, and a genuinely
 * different condition never collides with it.
 */
export function blockerFingerprint(parts: {
  code: string;
  ownership: string;
  subject?: string;
}): string {
  const canonical = `${parts.code}|${parts.ownership}|${(parts.subject ?? '').trim().toLowerCase()}`;
  // FNV-1a: tiny, deterministic, and stable across Node versions.
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `bf_${hash.toString(16).padStart(8, '0')}`;
}

/** The blocker topic the ask-once machinery keys on (decision-ledger topics are plain words). */
export function blockerTopic(blocker: { code: string; subject?: string }): string {
  if (blocker.code === 'board-identity-unknown') return 'exact board';
  return blocker.subject ?? blocker.code;
}

function toPreflightBlocker(b: PowerBlocker, decisions: readonly DecisionRecord[]): PreflightBlocker {
  const topic = blockerTopic(b);
  return {
    code: b.code,
    ownership: b.ownership,
    ...(b.subject !== undefined ? { subject: b.subject } : {}),
    explanation: b.message,
    remediationCategory: REMEDIATION_BY_CODE[b.code] ?? REMEDIATION_BY_OWNERSHIP[b.ownership],
    fingerprint: blockerFingerprint({ code: b.code, ownership: b.ownership, subject: b.subject }),
    ...(b.remediation !== undefined ? { evidence: b.remediation } : {}),
    // Already asked and answered without resolution => it must not gate the handoff again.
    exhausted: isTopicExhausted(decisions, topic),
  };
}

/**
 * Run the preflight. `decisions` is the carried ledger: a conversation-resolvable blocker whose
 * topic is already exhausted (asked once, answered "I don't know") no longer withholds review —
 * it rides INTO review as a visible unresolved item instead, exactly as the operator specified.
 */
export async function assessPreflight(
  req: Requirements,
  provider: ComponentSearchProvider,
  decisions: readonly DecisionRecord[] = [],
): Promise<PreflightResult> {
  const eligibility = await assessGenerationEligibility(req, provider);
  const blockers = eligibility.blockers.map((b) => toPreflightBlocker(b, decisions));

  const hasIncompatible = blockers.some((b) => b.ownership === 'design-incompatible');
  // Only a blocker the person can still act on withholds the handoff.
  const actionable = blockers.filter((b) => b.ownership === 'conversation-resolvable' && !b.exhausted);

  const status: PreflightStatus = hasIncompatible
    ? 'design-incompatible'
    : actionable.length > 0
      ? 'conversation-action-required'
      : blockers.length > 0
        ? 'review-with-catalog-blockers'
        : 'ready';

  return {
    status,
    blockers,
    mayOfferReview: status === 'ready' || status === 'review-with-catalog-blockers',
    // A downstream layer may be MORE conservative; nothing here may upgrade blocked to satisfied.
    generationEligible: eligibility.eligible,
  };
}

/** The single blocker a conversation-action-required / design-incompatible preflight should raise:
 *  the first unexhausted one in the evaluator's own order (deterministic, never model-chosen). */
export function leadBlocker(result: PreflightResult): PreflightBlocker | undefined {
  return (
    result.blockers.find((b) => b.ownership === 'design-incompatible') ??
    result.blockers.find((b) => b.ownership === 'conversation-resolvable' && !b.exhausted)
  );
}
