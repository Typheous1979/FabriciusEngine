// Rule applicability (redesign increment 5). A RULE pairs a deterministic check with an `applies(ctx)`
// predicate. A rule that does not apply to a scenario is EXCLUDED — its check is never run and never
// counted — so N/A is not a vacuous "satisfied" free pass that inflates the denominator. The checks
// keep their own internal edge handling; `applies` is the explicit, scoring-level gate.
//
// Universal rules (always apply): the well-formedness/topology checks + supply-rail. Conditional rules
// apply only when their feature is present (an LED, an I²C bus, a requested function — ANY function
// since #35, so an only-unmapped design runs job-fitness instead of skipping it — or a constraint).

import type { Check, CheckContext, CheckResult } from './types';
import type { Constraint } from '../shared/models/requirements';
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
  CHECK_CONSTRAINT_SUPPLY_RAIL,
  CHECK_CONSTRAINT_THROUGH_HOLE,
  CHECK_CONSTRAINT_MAX_CURRENT,
  CHECK_CONSTRAINT_BATTERY,
  CHECK_CONSTRAINT_FORM_FACTOR,
  CHECK_CONSTRAINT_BUDGET,
} from './constraint';
import { jobFitness, CHECK_JOB_FITNESS } from './job-fitness';

export interface Rule {
  id: string;
  check: Check;
  applies: (ctx: CheckContext) => boolean;
}

const always = (): boolean => true;
const hasLed = (ctx: CheckContext): boolean => ctx.netlist.components.some((c) => c.kind === 'led');
const hasI2c = (ctx: CheckContext): boolean => ctx.requirements.io.i2c > 0;
// #35: ANY requested function makes job-fitness applicable (was: mapped functions only, which let an
// only-unmapped design skip the rule entirely — the asymmetry's worst case).
const hasFunction = (ctx: CheckContext): boolean => ctx.requirements.functions.length > 0;
const requests =
  (kind: Constraint['kind']) =>
  (ctx: CheckContext): boolean =>
    ctx.requirements.constraints.some((c) => c.kind === kind);

/** The v1 SCORED rule set, in a stable order. */
export const RULES: readonly Rule[] = [
  { id: CHECK_PARTS_RESOLVABLE, check: partsResolvable, applies: always },
  { id: CHECK_BOM_COMPLETENESS, check: bomCompleteness, applies: always },
  { id: CHECK_NETLIST_GRAPH, check: netlistGraph, applies: always },
  { id: CHECK_JOB_FITNESS, check: jobFitness, applies: hasFunction },
  { id: CHECK_LED_SERIES_RESISTOR, check: ledSeriesResistor, applies: hasLed },
  { id: CHECK_LED_RESISTOR_VALUE, check: ledResistorValue, applies: hasLed },
  { id: CHECK_PULLUP_PRESENT, check: pullupPresent, applies: hasI2c },
  { id: CHECK_CONSTRAINT_SUPPLY_RAIL, check: constraintSupplyRail, applies: always },
  { id: CHECK_CONSTRAINT_THROUGH_HOLE, check: constraintThroughHole, applies: requests('through-hole-only') },
  { id: CHECK_CONSTRAINT_MAX_CURRENT, check: constraintMaxCurrent, applies: requests('max-current-ma') },
  { id: CHECK_CONSTRAINT_BATTERY, check: constraintBattery, applies: requests('battery-powered') },
];

// DROPPED from the scored rule set (redesign increment 6): these are perpetual `unknown` — free-text
// form-factor is not mechanically decidable, and `budget` has no price field (Part carries none). They
// would only ever contribute `unknown` (excluded from the denominator anyway), so presenting them as
// "rules" would be a false assurance. They are surfaced in the report as "not evaluated in v1". The
// check functions (constraintFormFactor/constraintBudget) remain in checks/ for reference but unscored.
export const NOT_EVALUATED_RULE_IDS: readonly string[] = [
  CHECK_CONSTRAINT_FORM_FACTOR,
  CHECK_CONSTRAINT_BUDGET,
];

/** Run only the rules applicable to this context. Pure. */
export function runRules(ctx: CheckContext, rules: readonly Rule[] = RULES): CheckResult[] {
  return rules.filter((rule) => rule.applies(ctx)).map((rule) => rule.check(ctx));
}

/** The ids of the rules applicable to this context, in registry order. */
export function applicableRuleIds(ctx: CheckContext, rules: readonly Rule[] = RULES): string[] {
  return rules.filter((rule) => rule.applies(ctx)).map((rule) => rule.id);
}
