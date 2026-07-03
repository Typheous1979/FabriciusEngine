// Constraint checks (M2 increment 3) — one per Requirements.constraints kind. Each scores ONLY when
// its constraint is requested; an unrequested constraint returns `unknown` so it is excluded from the
// score denominator rather than credited as a free pass. Where the constraint is requested, the
// verdict degrades to `unknown` exactly where the sparse catalog (ADR-0006) lacks the deciding spec.
// `constraint-budget` is `unknown` by construction: Part has no price field in v1 (decision 1).

import type { Constraint, Requirements } from '../shared/models/requirements';
import type { Part } from '../shared/models/part';
import { numericAttr, stringAttr } from './attr/attribute-access';
import { mk } from './result';
import type { Check, CheckContext, CheckResult } from './types';

export const CHECK_CONSTRAINT_SUPPLY_RAIL = 'constraint-supply-rail';
export const CHECK_CONSTRAINT_THROUGH_HOLE = 'constraint-through-hole';
export const CHECK_CONSTRAINT_MAX_CURRENT = 'constraint-max-current';
export const CHECK_CONSTRAINT_BATTERY = 'constraint-battery';
export const CHECK_CONSTRAINT_FORM_FACTOR = 'constraint-form-factor';
export const CHECK_CONSTRAINT_BUDGET = 'constraint-budget';

const SUPPLY_TOLERANCE_V = 0.3; // nominal-rail match window; a 5V part on a 3.3V rail is well outside.
const THT_RE = /through|tht|axial|radial|\bdip\b/i;
const SMD_RE = /\bsmd\b|\bsmt\b|0201|0402|0603|0805|1206|soic|qfn|qfp|bga|\bsot\b/i;

/** Type-safe lookup of a constraint by kind (narrows the discriminated union). */
function findConstraint<K extends Constraint['kind']>(
  req: Requirements,
  kind: K,
): Extract<Constraint, { kind: K }> | undefined {
  return req.constraints.find((c): c is Extract<Constraint, { kind: K }> => c.kind === kind);
}

/** The parts that make up the design (BOM lines), resolved to Part objects. */
function designParts(ctx: CheckContext): Part[] {
  const out: Part[] = [];
  for (const line of ctx.bom.lines) {
    const p = ctx.resolve(line.mpn);
    if (p) out.push(p);
  }
  return out;
}

/** Each part's rated supply voltage is within tolerance of the rail. Unknown if no rail / no spec. */
export const constraintSupplyRail: Check = (ctx): CheckResult => {
  // Candidate rail set (#22 multi-rail): the required scalar UNION any declared rails, positive-only. Rails
  // absent/empty -> [railVolts] -> BYTE-IDENTICAL verdict to the pre-#22 single-scalar behavior (this is the
  // property that keeps the 34 locked eval JSONs valid and eval 9/9). A part is satisfied if it matches SOME
  // declared rail (coverage-match). NOTE: with no netlist rail identity this does NOT verify a part is wired
  // to its matching rail — that connection-match is deferred netlist work.
  const { railVolts, rails } = ctx.requirements.supply;
  const candidateRails = [railVolts, ...(rails ?? []).map((r) => r.volts)].filter((v) => v > 0);
  if (candidateRails.length === 0) {
    return mk(CHECK_CONSTRAINT_SUPPLY_RAIL, 'unknown', 'supply rail unspecified (railVolts = 0)');
  }
  const railsLabel = `${candidateRails.join('/')}V`;
  const details: string[] = [];
  let sawViolation = false;
  let sawData = false;
  for (const p of designParts(ctx)) {
    const v = numericAttr(p, 'supply_voltage');
    if (v === undefined) {
      details.push(`${p.mpn}: no supply_voltage`);
      continue;
    }
    sawData = true;
    if (candidateRails.some((rv) => Math.abs(v - rv) <= SUPPLY_TOLERANCE_V)) {
      details.push(`${p.mpn}: ${v}V ok`);
    } else {
      sawViolation = true;
      details.push(`${p.mpn}: ${v}V vs rail(s) ${railsLabel}`);
    }
  }
  const status = sawViolation ? 'violated' : sawData ? 'satisfied' : 'unknown';
  return mk(CHECK_CONSTRAINT_SUPPLY_RAIL, status, details.join('; ') || 'no parts with supply_voltage');
};

/** If through-hole-only is required, every part's package must be THT. Unknown if not requested / no package. */
export const constraintThroughHole: Check = (ctx): CheckResult => {
  const c = findConstraint(ctx.requirements, 'through-hole-only');
  if (!c || c.value !== true) {
    return mk(CHECK_CONSTRAINT_THROUGH_HOLE, 'unknown', 'through-hole-only not requested');
  }
  const details: string[] = [];
  let sawViolation = false;
  let allTht = true;
  const parts = designParts(ctx);
  for (const p of parts) {
    const pkg = stringAttr(p, 'package');
    if (pkg === undefined) {
      allTht = false;
      details.push(`${p.mpn}: no package`);
    } else if (SMD_RE.test(pkg)) {
      sawViolation = true;
      details.push(`${p.mpn}: SMD package "${pkg}"`);
    } else if (THT_RE.test(pkg)) {
      details.push(`${p.mpn}: THT "${pkg}"`);
    } else {
      allTht = false;
      details.push(`${p.mpn}: ambiguous package "${pkg}"`);
    }
  }
  const status = sawViolation ? 'violated' : parts.length > 0 && allTht ? 'satisfied' : 'unknown';
  return mk(CHECK_CONSTRAINT_THROUGH_HOLE, status, details.join('; ') || 'no parts');
};

/** Sum of part currents <= max-current-ma. Almost always unknown: per-part current specs are sparse. */
export const constraintMaxCurrent: Check = (ctx): CheckResult => {
  const c = findConstraint(ctx.requirements, 'max-current-ma');
  if (!c) {
    return mk(CHECK_CONSTRAINT_MAX_CURRENT, 'unknown', 'max-current-ma not requested');
  }
  const parts = designParts(ctx);
  let totalMa = 0;
  for (const p of parts) {
    const ma = numericAttr(p, 'supply_current');
    if (ma === undefined) {
      return mk(
        CHECK_CONSTRAINT_MAX_CURRENT,
        'unknown',
        `current spec absent for ${p.mpn} — incomplete sum, cannot decide`,
      );
    }
    totalMa += ma;
  }
  return totalMa <= c.value
    ? mk(CHECK_CONSTRAINT_MAX_CURRENT, 'satisfied', `Σ ${totalMa}mA ≤ ${c.value}mA`)
    : mk(CHECK_CONSTRAINT_MAX_CURRENT, 'violated', `Σ ${totalMa}mA > ${c.value}mA`);
};

/** Battery feasibility. Violated on a contradictory wall source; satisfied with a defined rail. */
export const constraintBattery: Check = (ctx): CheckResult => {
  const c = findConstraint(ctx.requirements, 'battery-powered');
  if (!c || c.value !== true) {
    return mk(CHECK_CONSTRAINT_BATTERY, 'unknown', 'battery-powered not requested');
  }
  const { source, railVolts } = ctx.requirements.supply;
  if (source === 'usb' || source === 'mains-adapter') {
    return mk(CHECK_CONSTRAINT_BATTERY, 'violated', `battery-powered but source is ${source}`);
  }
  return railVolts > 0
    ? mk(CHECK_CONSTRAINT_BATTERY, 'satisfied', `defined ${railVolts}V rail is battery-feasible`)
    : mk(CHECK_CONSTRAINT_BATTERY, 'unknown', 'rail unspecified — battery feasibility undecidable');
};

/** Form-factor is a free-form string: not mechanically decidable in v1. Honest `unknown`. */
export const constraintFormFactor: Check = (ctx): CheckResult => {
  const c = findConstraint(ctx.requirements, 'form-factor');
  if (!c) {
    return mk(CHECK_CONSTRAINT_FORM_FACTOR, 'unknown', 'form-factor not requested');
  }
  return mk(
    CHECK_CONSTRAINT_FORM_FACTOR,
    'unknown',
    `form-factor "${c.value}" is free-form; not mechanically decidable in v1 (candidate rubric assertion)`,
  );
};

/** Budget is `unknown` by construction: Part carries no price field in v1 (decision 1, ADR pending). */
export const constraintBudget: Check = (ctx): CheckResult => {
  const c = findConstraint(ctx.requirements, 'budget');
  if (!c) {
    return mk(CHECK_CONSTRAINT_BUDGET, 'unknown', 'budget not requested');
  }
  return mk(
    CHECK_CONSTRAINT_BUDGET,
    'unknown',
    `budget $${c.maxUsd} not decidable: Part has no price field in v1 (decision 1)`,
  );
};
