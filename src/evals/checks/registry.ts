// The check registry — the single source of truth for which check ids exist, and the runner that
// executes a list of checks over one context. Keeping ids here (keyed by the same id each check
// stamps on its result) lets the harness assert self-consistency: every emitted result.id must be a
// registered check (a gate predicate in §5 of the M2 plan).

import type { Check, CheckContext, CheckResult } from './types';
import {
  partsResolvable,
  bomCompleteness,
  netlistGraph,
  ledSeriesResistor,
  CHECK_PARTS_RESOLVABLE,
  CHECK_BOM_COMPLETENESS,
  CHECK_NETLIST_GRAPH,
  CHECK_LED_SERIES_RESISTOR,
} from './structural';
import {
  ledResistorValue,
  pullupPresent,
  CHECK_LED_RESISTOR_VALUE,
  CHECK_PULLUP_PRESENT,
} from './value';
import {
  constraintSupplyRail,
  constraintThroughHole,
  constraintMaxCurrent,
  constraintBattery,
  constraintFormFactor,
  constraintBudget,
  CHECK_CONSTRAINT_SUPPLY_RAIL,
  CHECK_CONSTRAINT_THROUGH_HOLE,
  CHECK_CONSTRAINT_MAX_CURRENT,
  CHECK_CONSTRAINT_BATTERY,
  CHECK_CONSTRAINT_FORM_FACTOR,
  CHECK_CONSTRAINT_BUDGET,
} from './constraint';
import { jobFitness, CHECK_JOB_FITNESS } from './job-fitness';

/** The always-decidable structural checks (increment 2). */
export const STRUCTURAL_CHECKS: readonly Check[] = [
  partsResolvable,
  bomCompleteness,
  netlistGraph,
  ledSeriesResistor,
];

/** The data-dependent value + constraint checks (increment 3); these may return `unknown`. */
export const DATA_CHECKS: readonly Check[] = [
  ledResistorValue,
  pullupPresent,
  constraintSupplyRail,
  constraintThroughHole,
  constraintMaxCurrent,
  constraintBattery,
  constraintFormFactor,
  constraintBudget,
];

/** Always-decidable fitness rules (M2 redesign): job-fitness consults part categories but never
 * returns `unknown` (the category-coverage invariant guarantees mapping). */
export const FITNESS_CHECKS: readonly Check[] = [jobFitness];

/** Every check the harness knows about, in a stable order. */
export const ALL_CHECKS: readonly Check[] = [...STRUCTURAL_CHECKS, ...FITNESS_CHECKS, ...DATA_CHECKS];

/** id -> Check. The authoritative set of known check ids. */
export const CHECK_REGISTRY: ReadonlyMap<string, Check> = new Map<string, Check>([
  [CHECK_PARTS_RESOLVABLE, partsResolvable],
  [CHECK_BOM_COMPLETENESS, bomCompleteness],
  [CHECK_NETLIST_GRAPH, netlistGraph],
  [CHECK_LED_SERIES_RESISTOR, ledSeriesResistor],
  [CHECK_JOB_FITNESS, jobFitness],
  [CHECK_LED_RESISTOR_VALUE, ledResistorValue],
  [CHECK_PULLUP_PRESENT, pullupPresent],
  [CHECK_CONSTRAINT_SUPPLY_RAIL, constraintSupplyRail],
  [CHECK_CONSTRAINT_THROUGH_HOLE, constraintThroughHole],
  [CHECK_CONSTRAINT_MAX_CURRENT, constraintMaxCurrent],
  [CHECK_CONSTRAINT_BATTERY, constraintBattery],
  [CHECK_CONSTRAINT_FORM_FACTOR, constraintFormFactor],
  [CHECK_CONSTRAINT_BUDGET, constraintBudget],
]);

/** Run a list of checks over one context, in order. Pure. */
export function runChecks(checks: readonly Check[], ctx: CheckContext): CheckResult[] {
  return checks.map((check) => check(ctx));
}
