// The CANONICAL presentation model (Phase 1 UX Foundation) — the single React-free, theme-free
// derivation layer between the domain results and every renderer. BOTH renderArtifactText (the
// CLI/adversary text surface) and the web screens consume THESE models; neither re-derives. The
// derivations that previously lived duplicated in render-text.ts and artifact-view.tsx moved here:
// the multi-unit wired-count aggregate, the unrepresentable-vs-coverage dedup (#56), claim status
// wording, and the withheld-power mapping (#22). All user-facing wording is sourced from ./honesty —
// this file composes it, never re-types it. Layering: depends on shared models + recommender types
// only; no React, no DOM, no theme.

import type { Requirements, FunctionTag } from '../shared/models/requirements';
import type { BomLine } from '../shared/models/bom';
import type { RecommendationResult } from '../modules/recommend/recommender';
import type { CheckStatus } from '../checks/types';
import {
  CLAIM_STATUS_WORD,
  STRUCTURAL_TIER_LABEL,
  CLAIMS_HEADING,
  CLAIMS_DISCLAIMER,
  UNVERIFIED_SUGGESTION,
  COVERAGE_HEADING,
  UNACCOUNTED_IO_HEADING,
  MULTI_UNIT_NOTE,
  UNREPRESENTABLE_HEADING,
  UNREPRESENTABLE_SUFFIX,
  DESIGN_NOTES_LABEL,
  POWER_WITHHELD_HEADING,
  NOT_CHECKED_HEADING,
  NOT_CHECKED_NOTE,
} from './honesty';

// ---- Requirements review ---------------------------------------------------------------------------

export interface ReviewFunction {
  tag: FunctionTag;
  /** The user-attributed quantity (functionCounts). Absent = legacy io-derived quantity downstream. */
  count?: number;
}

export interface RequirementsReviewModel {
  purpose: string;
  controller: { family: string; requestedPart?: string };
  supply: { railVolts: number; source: string; rails: { volts: number; name?: string }[] };
  functions: ReviewFunction[];
  /** Constraints as plain readable lines. */
  constraints: string[];
  /** Honestly-derived gaps the conversation did not pin — shown BEFORE generation. */
  unresolved: string[];
  /** Original user wording, ONLY where the schema/session actually carries it. */
  userWording: { notes?: string; unrepresentable: string[] };
}

function constraintLine(c: Requirements['constraints'][number]): string {
  switch (c.kind) {
    case 'budget':
      return `budget: at most $${c.maxUsd}`;
    case 'battery-powered':
      return `battery powered: ${c.value ? 'yes' : 'no'}`;
    case 'max-current-ma':
      return `maximum current: ${c.value} mA`;
    case 'through-hole-only':
      return `through-hole parts only: ${c.value ? 'yes' : 'no'}`;
    case 'form-factor':
      return `form factor: ${c.value}`;
  }
}

export function requirementsReviewModel(
  req: Requirements,
  unrepresentable: string[] = [],
): RequirementsReviewModel {
  const unresolved: string[] = [];
  if (req.supply.railVolts === 0) {
    unresolved.push('supply rail voltage not specified');
  }
  if (req.supply.source === 'unspecified') {
    unresolved.push('power source not specified');
  }
  if (req.mcu.family === 'other' && req.mcu.part === undefined) {
    unresolved.push('microcontroller not pinned (family "other" with no named part)');
  }
  return {
    purpose: req.projectType,
    controller: { family: req.mcu.family, requestedPart: req.mcu.part },
    supply: {
      railVolts: req.supply.railVolts,
      source: req.supply.source,
      rails: (req.supply.rails ?? []).map((r) => ({ volts: r.volts, name: r.name })),
    },
    functions: req.functions.map((tag) => ({ tag, count: req.functionCounts?.[tag] })),
    constraints: req.constraints.map(constraintLine),
    unresolved,
    userWording: { notes: req.notes, unrepresentable: [...unrepresentable] },
  };
}

// ---- Design result ---------------------------------------------------------------------------------

export interface PresentedConnection {
  name: string;
  /** "U1.GPIO1 — SW1.1", or "(no pins)" for an empty net — the shared joined form. */
  pins: string;
}

export interface PresentedWithheldPower {
  /** "U2.VCC" — the destination endpoint whose tie was withheld. */
  endpoint: string;
  reason: string;
  status: 'violated' | 'unknown';
}

export interface PresentedCheck {
  id: string;
  tierLabel: string;
  status: CheckStatus;
  /** The honesty verdict word (met / not met / not determined) — never re-typed by a renderer. */
  statusWord: string;
  scope: string;
}

export interface DesignPresentationModel {
  parts: BomLine[];
  /** Present exactly when a BOM quantity exceeds the wired count of that MPN (the honest aggregate). */
  multiUnitNote?: string;
  connections: PresentedConnection[];
  withheldPower: PresentedWithheldPower[];
  /** Requested capabilities omitted — coverage, verbatim. */
  omitted: { request: string; reason: string }[];
  unaccountedIo: { field: string; request: string; reason: string }[];
  /** #56 dedup applied: values already surfaced as coverage lines render exactly once. */
  unrepresentable: string[];
  designNotes?: string;
  checks: PresentedCheck[];
  notChecked: string;
  headings: {
    omitted: string;
    unaccountedIo: string;
    unrepresentable: string;
    unrepresentableSuffix: string;
    designNotesLabel: string;
    withheldPower: string;
    checks: string;
    notChecked: string;
  };
  disclaimers: { unverified: string; checks: string };
  multiUnitNoteText: string;
}

export function designPresentationModel(result: RecommendationResult): DesignPresentationModel {
  const { bom, netlist, claims, coverage, unaccountedIo } = result;

  // The multi-unit aggregate (#2): a line whose quantity exceeds the number of that MPN actually wired
  // is rendered for ONE representative — the note says so. count > 0 guards minimal fixtures.
  const wiredCount = (mpn: string): number => netlist.components.filter((c) => c.mpn === mpn).length;
  const hasAggregate = bom.lines.some(
    (line) => wiredCount(line.mpn) > 0 && line.quantity > wiredCount(line.mpn),
  );

  // #56 dedup: a value already surfaced as a coverage line renders exactly once.
  const unrepresentable = (result.unrepresentable ?? []).filter(
    (v) => !coverage.some((c) => c.request === v || c.request === `${v} (function)`),
  );

  return {
    parts: bom.lines,
    multiUnitNote: hasAggregate ? MULTI_UNIT_NOTE : undefined,
    connections: netlist.nets.map((net) => ({
      name: net.name,
      pins:
        net.connections.length === 0
          ? '(no pins)'
          : net.connections.map((c) => `${c.component}.${c.pin}`).join(' — '),
    })),
    withheldPower: (result.withheldPower ?? []).map((w) => ({
      endpoint: `${w.destComponent}.${w.destPin}`,
      reason: w.reason,
      status: w.status,
    })),
    omitted: coverage.map((c) => ({ request: c.request, reason: c.reason })),
    unaccountedIo: unaccountedIo.map((l) => ({ field: l.field, request: l.request, reason: l.reason })),
    unrepresentable,
    designNotes: result.designNotes,
    checks: claims.map((c) => ({
      id: c.verifierId,
      tierLabel: STRUCTURAL_TIER_LABEL,
      status: c.status,
      statusWord: CLAIM_STATUS_WORD[c.status],
      scope: c.scope,
    })),
    notChecked: NOT_CHECKED_NOTE,
    headings: {
      omitted: COVERAGE_HEADING,
      unaccountedIo: UNACCOUNTED_IO_HEADING,
      unrepresentable: UNREPRESENTABLE_HEADING,
      unrepresentableSuffix: UNREPRESENTABLE_SUFFIX,
      designNotesLabel: DESIGN_NOTES_LABEL,
      withheldPower: POWER_WITHHELD_HEADING,
      checks: CLAIMS_HEADING,
      notChecked: NOT_CHECKED_HEADING,
    },
    disclaimers: { unverified: UNVERIFIED_SUGGESTION, checks: CLAIMS_DISCLAIMER },
    multiUnitNoteText: MULTI_UNIT_NOTE,
  };
}
