// Tiny shared constructor for a CheckResult, so each check reads as a verdict + reason.

import type { CheckResult, CheckStatus } from './types';

export function mk(id: string, status: CheckStatus, detail: string): CheckResult {
  return { id, status, detail };
}

/** Aggregate per-item verdicts: a real failure dominates; else absent data yields unknown. */
export function aggregate(sawViolation: boolean, sawData: boolean): CheckStatus {
  if (sawViolation) return 'violated';
  return sawData ? 'satisfied' : 'unknown';
}
