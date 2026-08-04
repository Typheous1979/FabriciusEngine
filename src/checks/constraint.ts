// Constraint checks (M2 increment 3) — one per Requirements.constraints kind. Each scores ONLY when
// its constraint is requested; an unrequested constraint returns `unknown` so it is excluded from the
// score denominator rather than credited as a free pass. Where the constraint is requested, the
// verdict degrades to `unknown` exactly where the sparse catalog (ADR-0006) lacks the deciding spec.
// `constraint-budget` is `unknown` by construction: Part has no price field in v1 (decision 1).

import type { Constraint, Requirements } from '../shared/models/requirements';
import type { Part } from '../shared/models/part';
import { numericAttr, stringAttr } from './attr/attribute-access';
import { candidateRails, assessPowerCompat } from './power-compat';
import { assessPowerChain, powerChainEngaged } from './power-chain';
import { mk } from './result';
import type { Check, CheckContext, CheckResult } from './types';

export const CHECK_CONSTRAINT_SUPPLY_RAIL = 'constraint-supply-rail';
export const CHECK_CONSTRAINT_THROUGH_HOLE = 'constraint-through-hole';
export const CHECK_CONSTRAINT_MAX_CURRENT = 'constraint-max-current';
export const CHECK_CONSTRAINT_BATTERY = 'constraint-battery';
export const CHECK_CONSTRAINT_FORM_FACTOR = 'constraint-form-factor';
export const CHECK_CONSTRAINT_BUDGET = 'constraint-budget';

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
  // The compatibility DECISION is single-sourced in ./power-compat (assessPowerCompat), shared with net
  // emission so the two can never drift on tolerance logic (#22, binding condition 8). This check keeps
  // its own detail FORMATTING (byte-identical to the pre-#22 wording — the property that keeps the 34
  // locked eval JSONs valid and eval 9/9). NOTE: with no netlist rail identity this does NOT verify a part
  // is wired to its matching rail — that connection-match is deferred netlist work.
  const rails = candidateRails(ctx.requirements.supply);
  if (rails.length === 0) {
    return mk(CHECK_CONSTRAINT_SUPPLY_RAIL, 'unknown', 'supply rail unspecified (railVolts = 0)');
  }
  // The EXACT-IDENTITY SEAM applied here too (final operator review of PR #93): a family-level
  // FALLBACK controller must never be positively verified against the rail. The placed module is a
  // tentative BOM selection, not the person's board, so naming it and reporting "3.3V ok … met"
  // asserts proof about hardware whose identity Requirements never established. When the exact
  // controller is unknown the check is UNKNOWN and says why, naming no fallback — while every
  // OTHER placed part is still assessed, so a genuine rail mismatch elsewhere is still caught.
  const exactBoard = boardPartOf(ctx);
  const placedController = placedControllerOf(ctx);
  const controllerUnverified = placedController !== undefined && exactBoard === undefined;

  const details: string[] = [];
  let sawViolation = false;
  let sawData = false;
  let unverifiedControllerMismatch = false;
  for (const p of designParts(ctx)) {
    if (controllerUnverified && p.mpn === placedController.mpn) {
      // FAIL-CLOSED ASYMMETRY: a substituted controller may never PROVE compatibility, but a
      // mismatch it exposes is still a doubt worth raising — dropping it outright would lose a
      // real rail-mismatch signal (evals/calibration/oled-golden__mismatch-rail, whose only
      // voltage-bearing part is the controller). The doubt is reported WITHOUT naming the
      // tentative part and never as a positive result.
      if (assessPowerCompat(numericAttr(p, 'supply_voltage'), rails).status === 'violated') {
        unverifiedControllerMismatch = true;
      }
      continue;
    }
    const a = assessPowerCompat(numericAttr(p, 'supply_voltage'), rails);
    if (a.partVoltage === undefined) {
      details.push(`${p.mpn}: no supply_voltage`);
      continue;
    }
    sawData = true;
    details.push(`${p.mpn}: ${a.reason}`); // "3.3V ok" | "3.3V vs rail(s) 5V" — the pre-#22 wording
    if (a.status === 'violated') sawViolation = true;
  }
  if (controllerUnverified) {
    // Never satisfied: the controller's own requirement is unverifiable. Violated when a real
    // mismatch exists — among the other parts, or exposed by the tentative controller itself.
    details.unshift(
      unverifiedControllerMismatch
        ? 'Controller supply compatibility: unknown — the exact controller part is not known, so its required supply voltage cannot be verified; the tentatively selected controller would not match the declared rail'
        : 'Controller supply compatibility: unknown — the exact controller part is not known, so its required supply voltage cannot be verified',
    );
    return mk(
      CHECK_CONSTRAINT_SUPPLY_RAIL,
      sawViolation || unverifiedControllerMismatch ? 'violated' : 'unknown',
      details.join('; '),
    );
  }
  const status = sawViolation ? 'violated' : sawData ? 'satisfied' : 'unknown';
  return mk(CHECK_CONSTRAINT_SUPPLY_RAIL, status, details.join('; ') || 'no parts with supply_voltage');
};

/** The controller actually PLACED in the BOM (representation), independent of whether its identity
 *  was ever established in Requirements. */
function placedControllerOf(ctx: CheckContext): Part | undefined {
  const line = ctx.bom.lines.find((l) => l.role === 'microcontroller');
  return line === undefined ? undefined : ctx.resolve(line.mpn);
}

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

/**
 * Battery feasibility. Violated on a contradictory wall source; and then:
 *
 * ENGAGED (power-chain data present — the Pico/four-AA live finding): the verdict comes from the
 * shared chain assessor, never from the mere existence of a declared rail. The corrected wording
 * carries the proven range or the failure reason; the misleading "battery-feasible" blessing NEVER
 * appears on an engaged chain, because a defined rail number is not feasibility evidence.
 *
 * LEGACY (no power-chain data): byte-identical to the pre-fix wording — the compat contract that
 * keeps the frozen eval JSONs and their expectations untouched. The legacy blind spot is the
 * documented #37 single-rail boundary, closed only when the new data is present.
 */
export const constraintBattery: Check = (ctx): CheckResult => {
  const c = findConstraint(ctx.requirements, 'battery-powered');
  if (!c || c.value !== true) {
    return mk(CHECK_CONSTRAINT_BATTERY, 'unknown', 'battery-powered not requested');
  }
  const { source, railVolts } = ctx.requirements.supply;
  if (source === 'usb' || source === 'mains-adapter') {
    return mk(CHECK_CONSTRAINT_BATTERY, 'violated', `battery-powered but source is ${source}`);
  }
  if (powerChainEngaged(ctx.requirements.supply)) {
    const board = boardPartOf(ctx);
    // A named converter resolves through the SAME parts map the checks already use: when the
    // recommender placed it, it is in the BOM and resolves; when it did not, the claim stays unknown
    // — the check and the recommender cannot disagree.
    const chain = assessPowerChain(ctx.requirements, board, {
      converterFor: (claim) =>
        claim.part !== undefined
          ? (ctx.resolveExactName?.(claim.part) ?? ctx.resolve(claim.part))
          : undefined,
    });
    if (chain.status === 'satisfied') {
      const src = chain.source;
      return mk(
        CHECK_CONSTRAINT_BATTERY,
        'satisfied',
        `battery source ${src.minVolts}–${src.maxVolts}V proven to supply every declared rail`,
      );
    }
    return mk(
      CHECK_CONSTRAINT_BATTERY,
      chain.status,
      `power chain ${chain.status === 'violated' ? 'violated' : 'unproven'}: ${chain.unresolved[0] ?? 'the source-to-rail path is not established'}`,
    );
  }
  return railVolts > 0
    ? mk(CHECK_CONSTRAINT_BATTERY, 'satisfied', `defined ${railVolts}V rail is battery-feasible`)
    : mk(CHECK_CONSTRAINT_BATTERY, 'unknown', 'rail unspecified — battery feasibility undecidable');
};

/**
 * The design's board AS SAFETY EVIDENCE — deliberately narrow (operator live review of PR #93):
 * part-specific electrical evidence may be used only when the EXACT catalog part was established
 * in Requirements. The adversary caught the alternative: this function used to read whatever the
 * BOM had placed, so a family-level FALLBACK (an unnamed "rp2040" project placing
 * RASPBERRY-PI-PICO) supplied VSYS limits and let the artifact assert a proven power chain while
 * the eligibility gate correctly reported the board identity as unknown.
 *
 * Three conditions, all required, and identity is NEVER inferred from the BOM, the category, the
 * family tag, the part role, or design notes:
 *   1. requirements.mcu.part is present — the person named a board;
 *   2. that name resolves uniquely through the shared exact-identity resolver;
 *   3. the PLACED microcontroller is that same canonical part (placement and evidence agree).
 * Otherwise no board evidence is passed, the chain stays unknown, and the check renders an
 * explicit unknown — never a silent omission and never an upgrade to satisfied.
 */
function boardPartOf(ctx: CheckContext): Part | undefined {
  const named = ctx.requirements.mcu.part;
  if (named === undefined || named === '') {
    return undefined;
  }
  const exact = ctx.resolveExactName?.(named);
  if (exact === undefined) {
    return undefined;
  }
  const line = ctx.bom.lines.find((l) => l.role === 'microcontroller');
  const placed = line === undefined ? undefined : ctx.resolve(line.mpn);
  return placed !== undefined && placed.mpn === exact.mpn ? exact : undefined;
}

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
