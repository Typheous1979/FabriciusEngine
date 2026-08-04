// Deterministic REPLAY of a preflight diagnostic artifact (#94 slice 1).
//
// Takes a `replay.json` written by DiagnosticsRecorder and re-runs the SAME deterministic
// preflight over its normalized Requirements + carried decisions, comparing the result against the
// recorded expectation. There is NO provider call and no transcript — that is the point: a live
// blocker becomes a keyless regression case.
//
// Used by tests and by the keyless CLI (scripts/preflight-replay.mjs → src/cli/preflight-replay.ts).

import type { ComponentSearchProvider } from '../modules/search/component-search-provider';
import { assessPreflight } from './preflight';
import type { PreflightReplayArtifact } from './diagnostics';
import { DIAGNOSTICS_SCHEMA_VERSION } from './diagnostics';

export interface ReplayMismatch {
  field: string;
  expected: string;
  actual: string;
}

export interface ReplayOutcome {
  ok: boolean;
  mismatches: ReplayMismatch[];
}

/** Narrow an unknown parsed JSON into a replay artifact, or explain why it is not one. */
export function isReplayArtifact(v: unknown): v is PreflightReplayArtifact {
  if (v === null || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  const e = o.expected as Record<string, unknown> | undefined;
  return (
    typeof o.schemaVersion === 'number' &&
    typeof o.runId === 'string' &&
    typeof o.requirements === 'object' &&
    o.requirements !== null &&
    Array.isArray(o.decisions) &&
    e !== undefined &&
    typeof e.status === 'string' &&
    Array.isArray(e.blockerCodes) &&
    typeof e.mayOfferReview === 'boolean'
  );
}

/**
 * Re-run the deterministic preflight and compare. Every difference is reported; an empty mismatch
 * list means the artifact reproduces exactly.
 */
export async function replayPreflight(
  artifact: PreflightReplayArtifact,
  provider: ComponentSearchProvider,
): Promise<ReplayOutcome> {
  const mismatches: ReplayMismatch[] = [];
  if (artifact.schemaVersion !== DIAGNOSTICS_SCHEMA_VERSION) {
    mismatches.push({
      field: 'schemaVersion',
      expected: String(DIAGNOSTICS_SCHEMA_VERSION),
      actual: String(artifact.schemaVersion),
    });
  }
  const result = await assessPreflight(artifact.requirements, provider, artifact.decisions);

  const compare = (field: string, expected: string, actual: string): void => {
    if (expected !== actual) mismatches.push({ field, expected, actual });
  };
  compare('status', artifact.expected.status, result.status);
  compare('mayOfferReview', String(artifact.expected.mayOfferReview), String(result.mayOfferReview));
  compare(
    'generationEligible',
    String(artifact.expected.generationEligible),
    String(result.generationEligible),
  );
  compare('blockerCodes', artifact.expected.blockerCodes.join(','), result.blockers.map((b) => b.code).join(','));
  compare('ownerships', artifact.expected.ownerships.join(','), result.blockers.map((b) => b.ownership).join(','));
  compare(
    'fingerprints',
    artifact.expected.fingerprints.join(','),
    result.blockers.map((b) => b.fingerprint).join(','),
  );

  return { ok: mismatches.length === 0, mismatches };
}
