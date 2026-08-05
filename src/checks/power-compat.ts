// Power-connection voltage-domain compatibility (#22, fail-closed power safety). The SINGLE SOURCE of
// the voltage-tolerance decision, consumed by BOTH the supply-rail check (./constraint.ts) and net
// emission (modules/recommend/trivial-recommender.ts) so the two can NEVER independently implement
// tolerance logic (binding condition 8). Three-valued (ADR-0013): satisfied | violated | unknown —
// absent data is `unknown`, never silently satisfied and never a guess. This is a structural /
// decidable-physics predicate; it asserts nothing about electrical correctness or safety (ADR-0013 §10;
// SPEC §4). Depends only on shared/models (downward), like every check.

import type { Requirements } from '../shared/models/requirements';
import type { CheckStatus } from './types';

/** Nominal-rail match window; a 5V part on a 3.3V rail is well outside (the pre-#22 constraint value). */
export const SUPPLY_TOLERANCE_V = 0.3;

/** The structured evidence a compatibility assessment carries (binding condition 1). */
export interface PowerCompatAssessment {
  status: CheckStatus; // satisfied | violated | unknown
  railVolts: number[]; // the observed candidate rail voltage(s)
  partVoltage?: number; // the part's accepted supply voltage, when on record
  reason: string;
}

/**
 * The candidate rail set (#22 multi-rail): the required primary scalar UNION any declared rails,
 * positive-only. Rails absent/empty -> [railVolts] -> the pre-#22 single-scalar behavior.
 */
export function candidateRails(supply: Requirements['supply']): number[] {
  const { railVolts, rails } = supply;
  // An ABSENT railVolts contributes no candidate — exactly like the legacy 0 sentinel, but without
  // asserting a 0 V rail anywhere in the model.
  const declared = railVolts === undefined ? [] : [railVolts];
  return [...declared, ...(rails ?? []).map((r) => r.volts)].filter((v) => v > 0);
}

/**
 * Assess one part's supply voltage against the candidate rails. Absent rail OR absent part voltage ->
 * `unknown` (decidable-absence, never a guess). A part satisfies if it matches SOME candidate rail
 * within tolerance (coverage-match, the pre-#22 semantics).
 */
export function assessPowerCompat(
  partVoltage: number | undefined,
  railVolts: number[],
): PowerCompatAssessment {
  if (railVolts.length === 0) {
    return { status: 'unknown', railVolts, partVoltage, reason: 'supply rail unspecified — no rail voltage is declared' };
  }
  if (partVoltage === undefined) {
    return { status: 'unknown', railVolts, reason: `no supply_voltage on record; rail(s) ${railVolts.join('/')}V` };
  }
  const ok = railVolts.some((rv) => Math.abs(partVoltage - rv) <= SUPPLY_TOLERANCE_V);
  return {
    status: ok ? 'satisfied' : 'violated',
    railVolts,
    partVoltage,
    reason: ok ? `${partVoltage}V ok` : `${partVoltage}V vs rail(s) ${railVolts.join('/')}V`,
  };
}
