// The check registry — the single source of truth for which check ids exist, and the runner that
// executes a list of checks over one context. Keeping ids here (keyed by the same id each check
// stamps on its result) lets the harness assert self-consistency: every emitted result.id must be a
// registered check (a gate predicate in §5 of the M2 plan).

import type { Check } from './types';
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
import type { CheckContext, CheckResult } from './types';

/** The always-decidable structural checks (increment 2). */
export const STRUCTURAL_CHECKS: readonly Check[] = [
  partsResolvable,
  bomCompleteness,
  netlistGraph,
  ledSeriesResistor,
];

/** id -> Check. The authoritative set of known check ids. */
export const CHECK_REGISTRY: ReadonlyMap<string, Check> = new Map<string, Check>([
  [CHECK_PARTS_RESOLVABLE, partsResolvable],
  [CHECK_BOM_COMPLETENESS, bomCompleteness],
  [CHECK_NETLIST_GRAPH, netlistGraph],
  [CHECK_LED_SERIES_RESISTOR, ledSeriesResistor],
]);

/** Run a list of checks over one context, in order. Pure. */
export function runChecks(checks: readonly Check[], ctx: CheckContext): CheckResult[] {
  return checks.map((check) => check(ctx));
}
