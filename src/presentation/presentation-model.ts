// The CANONICAL presentation model (Phase 1 UX Foundation) — the single React-free, theme-free
// derivation layer between the domain results and every renderer. BOTH renderArtifactText (the
// CLI/adversary text surface) and the web screens consume THESE models; neither re-derives. The
// derivations that previously lived duplicated in render-text.ts and artifact-view.tsx moved here:
// the multi-unit wired-count aggregate, the unrepresentable-vs-coverage dedup (#56), claim status
// wording, and the withheld-power mapping (#22). The UX-repair pass added: truthful wording
// PROVENANCE (yourWords = verbatim user input ONLY; designNotes = synthesized/normalized — never
// mixed), novice-first labels with the internal enum kept as secondary technical detail, the
// design-status summary, and derived REQUIRED ACTIONS (what / why it matters / next step). All
// user-facing domain-honesty wording is sourced from ./honesty — composed, never re-typed. Layering:
// shared models + recommender types only; no React, no DOM, no theme.

import type { Requirements, FunctionTag, ProjectType, McuFamily, SupplySource } from '../shared/models/requirements';
import {
  blockerKey,
  powerChainReviewBlockers,
  resolveSourceRange,
  type BlockerOwnership,
  type PowerBlocker,
} from '../checks/power-chain';
import { audioIntentReviewBlockers } from '../checks/audio-chain';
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
  POWER_CHAIN_VOLTAGE_ONLY_NOTE,
  AUDIO_HEADING,
  AUDIO_CAPABILITY_NOTE,
  AUDIO_NOT_CHECKED_NOTE,
} from './honesty';

// ---- novice-first labels (presentation vocabulary; the enum stays as secondary technical detail) --

const PURPOSE_LABELS: Record<ProjectType, string> = {
  'sensor-logger': 'Sensing / data logging',
  'actuator-control': 'Controlling motors or devices',
  'indicator-display': 'Indicators and displays',
  'power-supply': 'Power supply',
  'data-comm': 'Data communication',
  audio: 'Audio',
  robotics: 'Robotics',
  other: 'Other project type',
};

const FAMILY_LABELS: Record<McuFamily, string> = {
  esp32: 'ESP32 board',
  esp8266: 'ESP8266 board',
  rp2040: 'Raspberry Pi Pico (RP2040) board',
  'atmega328-arduino': 'Arduino Uno-class board',
  stm32: 'STM32 board',
  none: 'No microcontroller',
  other: 'Another controller',
};

const SOURCE_LABELS: Record<SupplySource, string> = {
  usb: 'USB power',
  battery: 'Battery power',
  'mains-adapter': 'Wall adapter',
  // Final operator review: an unestablished source is stated as exactly that — never an inferred or
  // defaulted source type.
  unspecified: 'Power source not established',
};

const humanizeTag = (tag: FunctionTag): string => tag.replace(/-/g, ' ');

// ---- Requirements review ---------------------------------------------------------------------------

export interface ReviewFunction {
  tag: FunctionTag;
  /** Novice-readable label; the raw tag stays available as secondary technical detail. */
  label: string;
  /** The user-attributed quantity (functionCounts). Absent = legacy io-derived quantity downstream. */
  count?: number;
}

/** The captured power facts, displayed VERBATIM-faithful on review (operator finding: the captured
 *  chemistry/count/range/claim were invisible). Derived purely from Requirements — the catalog
 *  VERDICT arrives separately through the eligibility blockers in `unresolved`. */
export interface ReviewPowerModel {
  source: {
    chemistry?: string;
    cellCount?: number;
    nominalVolts?: number;
    /** Present when the range is bounded (explicit or chemistry-derived); basis names which. */
    range?: { minVolts: number; maxVolts: number; basis: string };
  };
  /** Every claimed conversion, each carrying the standing unverified note. */
  transitions: {
    toVolts: number;
    fromVolts?: number;
    /** The BOUNDED source range feeding this transition (operator finding: review displayed the
     *  claim's midpoint fromVolts, losing the range). Present exactly when the source is bounded;
     *  display MUST prefer it — the assessor verifies the whole range, never a midpoint. */
    fromRange?: { minVolts: number; maxVolts: number };
    mechanism: string;
    part?: string;
    inputPath?: string;
    note: string;
  }[];
  /** A DIRECT source-to-input claim (operator live review of PR #93) — displayed as what it is:
   *  the bounded source connected straight to a named input on the named controller. There is no
   *  destination rail, no mechanism, and no toVolts here, because the person requested none. */
  directInput?: {
    /** "4.8–6.2 V battery source" (or the honest nominal-only wording when unbounded). */
    sourceLabel: string;
    /** The controller as the person's requirements name it: exact part when known, else family. */
    destination: string;
    inputPath: string;
    /** True when a converter/regulator was explicitly refused — shown as binding, never restated
     *  with hardware the person declined. */
    converterRefused: boolean;
    note: string;
  };
  /** Named physical source hardware, verbatim as captured (operator root-cause fix): a holder is
   *  representation, never a conversion path. */
  sourceHardware?: { role: string; part: string }[];
  /** The RESOLVED holder/regulator identities for a satisfied chain (from the eligibility layer —
   *  the same shared resolvers the recommender places from), the converter carrying its MODELED
   *  input path and output rail. Absent while anything is unproven. */
  resolvedHardware?: {
    converters: { claim: string; mpn: string; manufacturer: string; inputPath: string; toVolts: number }[];
    holder?: { mpn: string; manufacturer: string; cellCount: number };
  };
}

/** The ownership-specific remediation wording (final operator review). The catalog wording MUST NOT
 *  suggest that more conversation can verify catalog evidence — it cannot. */
export const CONVERSATION_RESOLVABLE_REMEDIATION =
  'Return to the conversation and provide the missing information.';
export const CATALOG_RESOLVABLE_REMEDIATION =
  "This part's power-input path is not yet verified in the catalog. Choose a catalog-supported controller or power arrangement, or wait for catalog coverage to be added.";
export const DESIGN_INCOMPATIBLE_REMEDIATION =
  'The catalog evidence shows this power arrangement cannot work as described — a different controller, source, or conversion approach is needed.';

const REMEDIATION_BY_OWNERSHIP: Record<BlockerOwnership, string> = {
  'conversation-resolvable': CONVERSATION_RESOLVABLE_REMEDIATION,
  'catalog-resolvable': CATALOG_RESOLVABLE_REMEDIATION,
  'design-incompatible': DESIGN_INCOMPATIBLE_REMEDIATION,
};

/** One unresolved review condition: the root-cause message, WHO can resolve it, and the matching
 *  remediation — deduplicated by stable reason code (+ subject for genuinely distinct conditions). */
export interface ReviewUnresolvedItem {
  code: string;
  ownership: BlockerOwnership;
  message: string;
  remediation: string;
}

export interface RequirementsReviewModel {
  purpose: { label: string; technical: string };
  controller: { label: string; technical: string; requestedPart?: string };
  supply: {
    /** Absent when the design declares no rail (direct-input). */
    railVolts?: number;
    source: string;
    sourceLabel: string;
    rails: { volts: number; name?: string }[];
  };
  functions: ReviewFunction[];
  /** Constraints as plain readable lines. */
  constraints: string[];
  /** Honestly-derived BLOCKING gaps the conversation did not pin — shown BEFORE what was understood.
   *  Derived from `unresolvedItems` (the messages) — kept for every string-level consumer. */
  unresolved: string[];
  /** The structured, deduplicated, ownership-classified unresolved conditions. */
  unresolvedItems: ReviewUnresolvedItem[];
  /** True when unresolved power/controller information must block generation. */
  blocking: boolean;
  /** The captured power facts (source description + claimed conversions) — present exactly when the
   *  Requirements carry them. */
  power?: ReviewPowerModel;
  /** VERBATIM user input ONLY (transcript quotes + session-carried values). Never synthesized text. */
  yourWords: string[];
  /** Synthesized/normalized notes from extraction. NEVER labeled as the user's words. */
  designNotes?: string;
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

/** The standing wording for a claimed-but-unproven conversion — displayed with every transition. */
export const TRANSITION_UNVERIFIED_NOTE =
  'claimed in conversation — not yet verified against catalog data';

// 'board-intrinsic' covers BOTH an onboard-regulator claim and a direct feed into a named board
// power input ("straight to VDD") — the label must not assert a regulator the person may have
// explicitly refused (operator Test B: "do not use a regulator").
const TRANSITION_MECHANISM_LABEL: Record<'part' | 'board-intrinsic', string> = {
  'board-intrinsic': "the board's own power input",
  part: 'a separate converter part',
};

/** The standing note for a direct source-to-input claim: recorded exactly, never blessed. */
export const DIRECT_INPUT_UNVERIFIED_NOTE =
  'connected directly as described — compatibility is decided by the checks below, not by this line';

function reviewPowerModel(req: Requirements, resolvedPower?: ReviewPowerModel['resolvedHardware']): ReviewPowerModel | undefined {
  const { sourceVolts, sourceHardware, transitions, directInput } = req.supply;
  if (
    sourceVolts === undefined &&
    (transitions?.length ?? 0) === 0 &&
    (sourceHardware?.length ?? 0) === 0 &&
    directInput === undefined
  ) {
    return undefined;
  }
  const range = resolveSourceRange(sourceVolts);
  const bounded =
    range.bounded && range.minVolts !== undefined && range.maxVolts !== undefined
      ? { minVolts: range.minVolts, maxVolts: range.maxVolts }
      : undefined;
  // The direct claim, in the person's own terms: bounded source → the named controller's named
  // input. No mechanism, no destination rail, no derived voltage of any kind.
  const directInputModel =
    directInput === undefined
      ? undefined
      : {
          sourceLabel:
            bounded !== undefined
              ? `${bounded.minVolts}–${bounded.maxVolts} V ${SOURCE_LABELS[req.supply.source].toLowerCase()}`
              : sourceVolts?.nominalVolts !== undefined
                ? `about ${sourceVolts.nominalVolts} V ${SOURCE_LABELS[req.supply.source].toLowerCase()} (nominal only — no bounded range)`
                : SOURCE_LABELS[req.supply.source],
          destination: req.mcu.part ?? FAMILY_LABELS[req.mcu.family],
          inputPath: directInput.inputPath,
          converterRefused: directInput.converterRefused === true,
          note: DIRECT_INPUT_UNVERIFIED_NOTE,
        };
  return {
    ...(directInputModel !== undefined ? { directInput: directInputModel } : {}),
    source: {
      chemistry: sourceVolts?.chemistry,
      cellCount: sourceVolts?.cellCount,
      nominalVolts: sourceVolts?.nominalVolts,
      range: bounded !== undefined ? { ...bounded, basis: range.detail } : undefined,
    },
    transitions: (transitions ?? []).map((t) => ({
      toVolts: t.toVolts,
      fromVolts: t.fromVolts,
      // The bounded source range is what the assessor verifies — display it whole, never a midpoint.
      fromRange: bounded,
      mechanism: TRANSITION_MECHANISM_LABEL[t.via],
      part: t.part,
      inputPath: t.inputPath,
      note: TRANSITION_UNVERIFIED_NOTE,
    })),
    ...(sourceHardware !== undefined && sourceHardware.length > 0
      ? { sourceHardware: sourceHardware.map((h) => ({ role: h.role, part: h.part })) }
      : {}),
    ...(resolvedPower !== undefined ? { resolvedHardware: resolvedPower } : {}),
  };
}

export function requirementsReviewModel(
  req: Requirements,
  opts: {
    yourWords?: string[];
    extraUnresolvedItems?: PowerBlocker[];
    /** The satisfied chain's resolved holder/regulator identities (generation-eligibility layer). */
    resolvedPower?: ReviewPowerModel['resolvedHardware'];
  } = {},
): RequirementsReviewModel {
  // Every unresolved condition is a structured blocker: stable code (deduplication identity),
  // ownership (who can actually resolve it), root-cause message. The requirements-decidable ones are
  // built here + in checks/power-chain.ts; the CATALOG-verified ones arrive from the
  // generation-eligibility preflight via opts. One root cause renders once; distinct conditions
  // (different subjects) never collapse just because wording overlaps.
  const blockers: PowerBlocker[] = [];
  // A DIRECT source-to-input design declares no rail by construction (operator live review): the
  // person asked for a wire to a pin, not for a rail, so asking them to specify one would be a
  // question about something they never requested. The direct-input assessor owns compatibility.
  if ((req.supply.railVolts === undefined || req.supply.railVolts === 0) && req.supply.directInput === undefined) {
    blockers.push({
      code: 'rail-volts-unspecified',
      ownership: 'conversation-resolvable',
      message: 'supply rail voltage not specified',
    });
  }
  if (req.supply.source === 'unspecified') {
    blockers.push({
      code: 'power-source-unspecified',
      ownership: 'conversation-resolvable',
      message: 'power source not specified',
    });
  }
  if (req.mcu.family === 'other' && req.mcu.part === undefined) {
    blockers.push({
      code: 'mcu-unpinned',
      ownership: 'conversation-resolvable',
      message: 'microcontroller not pinned (family "other" with no named part)',
    });
  }
  blockers.push(...powerChainReviewBlockers(req.supply));
  // The requirements-decidable AUDIO intent blockers (operator Test C): an unsupported requested
  // capability and explicitly forbidden support hardware — decidable from the Requirements alone,
  // so review shows them with or without the catalog roundtrip. The catalog-verified direct-drive
  // violation arrives via opts.extraUnresolvedItems (the eligibility preflight), like power.
  blockers.push(...audioIntentReviewBlockers(req));
  const seen = new Set(blockers.map(blockerKey));
  for (const extra of opts.extraUnresolvedItems ?? []) {
    if (!seen.has(blockerKey(extra))) {
      seen.add(blockerKey(extra));
      blockers.push(extra);
    }
  }
  const unresolvedItems: ReviewUnresolvedItem[] = blockers.map((b) => ({
    code: b.code,
    ownership: b.ownership,
    message: b.message,
    // A blocker may carry condition-specific remediation (the audio classes); the ownership
    // default applies otherwise — never re-typed by a renderer.
    remediation: b.remediation ?? REMEDIATION_BY_OWNERSHIP[b.ownership],
  }));
  const unresolved = unresolvedItems.map((i) => i.message);
  return {
    purpose: { label: PURPOSE_LABELS[req.projectType], technical: req.projectType },
    controller: {
      label: FAMILY_LABELS[req.mcu.family],
      technical: req.mcu.family,
      requestedPart: req.mcu.part,
    },
    supply: {
      railVolts: req.supply.railVolts,
      source: req.supply.source,
      sourceLabel: SOURCE_LABELS[req.supply.source as SupplySource] ?? req.supply.source,
      rails: (req.supply.rails ?? []).map((r) => ({ volts: r.volts, name: r.name })),
    },
    functions: req.functions.map((tag) => ({
      tag,
      label: humanizeTag(tag),
      count: req.functionCounts?.[tag],
    })),
    constraints: req.constraints.map(constraintLine),
    power: reviewPowerModel(req, opts.resolvedPower),
    unresolved,
    unresolvedItems,
    blocking: unresolved.length > 0,
    yourWords: [...(opts.yourWords ?? [])],
    designNotes: req.notes,
  };
}

// ---- Design result ---------------------------------------------------------------------------------

export interface PresentedConnection {
  name: string;
  /** "U1.GPIO1 — SW1.1", or "(no pins)" for an empty net — the shared joined form. */
  pins: string;
}

export interface PresentedWithheldPower {
  /** "U2.VCC" — the raw endpoint (secondary technical detail). */
  endpoint: string;
  /** The part the novice recognizes (mpn/role), for the primary explanation. */
  partLabel: string;
  reason: string;
  status: 'violated' | 'unknown';
}

/**
 * The audio-output block (#68/#85 slice 2) — present exactly when the result carries an audioChain
 * (audio-engaged shapes only). `resolved` mirrors the satisfied chain: exact identities, the signal
 * path, and the VERIFIED relationships stated as catalog comparisons — never as loudness, fidelity,
 * or playback capability. The capability boundary and the audio not-checked ceiling accompany the
 * block unconditionally (a satisfied chain is where overclaiming is most tempting).
 */
export interface PresentedAudio {
  heading: string;
  status: 'satisfied' | 'violated' | 'unknown';
  /** The honesty verdict word (met / not met / not determined). */
  statusWord: string;
  /** Unresolved chain lines, verbatim from the assessor (empty when satisfied). */
  unresolved: string[];
  resolved?: {
    amplifier: string;
    speaker: string;
    signalPath: string;
    speakerImpedance: string;
    supplyRelationship: string;
    outputPowerRelationship: string;
    /** The placed application support network, one exact identity + datasheet role/value each. */
    supportComponents: string[];
    /** The deterministic control-pin straps, each with its documented meaning. */
    controlStates: string[];
  };
  /** Tone-only boundary: music/voice/recorded audio is never claimed. */
  capabilityNote: string;
  /** What no audio check examined (loudness, fidelity, enclosure, current, battery life). */
  notCheckedNote: string;
}

export interface PresentedCheck {
  id: string;
  tierLabel: string;
  status: CheckStatus;
  /** The honesty verdict word (met / not met / not determined) — never re-typed by a renderer. */
  statusWord: string;
  scope: string;
}

export interface RequiredAction {
  what: string;
  whyItMatters: string;
  nextStep: string;
}

export type DesignOverallState = 'ready-for-review' | 'requires-attention' | 'blocked';

export interface DesignStatusSummary {
  overall: DesignOverallState;
  label: string;
  parts: number;
  connections: number;
  withheld: number;
  omittedOrUnresolved: number;
}

export interface DesignPresentationModel {
  status: DesignStatusSummary;
  /** What happened / why it matters / what to do next — rendered BEFORE the BOM when non-empty. */
  requiredActions: RequiredAction[];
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
  /** Present exactly when the result carries a power-chain verdict (engaged shapes): voltage
   *  compatibility is NEVER presented as current sufficiency or full power verification. */
  powerChainNote?: string;
  /** Present exactly when the result carries an audio-chain verdict (audio-engaged shapes). */
  audio?: PresentedAudio;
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

const OVERALL_LABEL: Record<DesignOverallState, string> = {
  'ready-for-review': 'Ready for review',
  'requires-attention': 'Requires attention',
  blocked: 'Blocked',
};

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

  // The part a novice recognizes for a withheld endpoint: resolve the ref to its mpn (fallback: ref).
  const partLabelFor = (ref: string): string =>
    netlist.components.find((c) => c.ref === ref)?.mpn ?? ref;

  const withheldPower: PresentedWithheldPower[] = (result.withheldPower ?? []).map((w) => ({
    endpoint: `${w.destComponent}.${w.destPin}`,
    partLabel: partLabelFor(w.destComponent),
    reason: w.reason,
    status: w.status,
  }));

  // Required actions — what happened / why it matters / next step, derived from the honest surfaces.
  // A non-satisfied power chain leads: the design has no proven way to power itself, which outranks
  // any per-part detail below it.
  const chainUnproven = result.powerChain !== undefined && result.powerChain.status !== 'satisfied';
  const requiredActions: RequiredAction[] = [
    ...(chainUnproven
      ? [
          {
            what: 'A usable power chain is not established, so power connections were not generated.',
            whyItMatters:
              result.powerChain?.unresolved.join(' ') ??
              'The path from the power source to the declared rails is unproven.',
            nextStep:
              'Establish the source voltage range (chemistry and cell count, or a measured minimum–maximum) and a verified conversion path in conversation, then generate again.',
          },
        ]
      : []),
    ...withheldPower.map((w) => ({
      what: `A power connection for ${w.partLabel} was not generated.`,
      whyItMatters: w.reason,
      nextStep:
        w.status === 'violated'
          ? 'Add a compatible supply or a step-down regulator for this part, then generate again.'
          : "Find this part's supply voltage on its datasheet — compatibility could not be determined without it.",
    })),
    ...coverage.map((c) => ({
      what: `${c.request} could not be included.`,
      whyItMatters: `${c.reason} — the design is missing something you asked for.`,
      nextStep: 'Source this part separately, or adjust the project in conversation.',
    })),
  ];

  // The audio-output block (#68/#85 slice 2): derived exactly when the result carries an audioChain.
  // Every relationship is stated as the catalog comparison it is; the capability boundary and the
  // audio not-checked ceiling ride along unconditionally.
  let audio: PresentedAudio | undefined;
  if (result.audioChain !== undefined) {
    const a = result.audioChain;
    const r = a.resolved;
    audio = {
      heading: AUDIO_HEADING,
      status: a.status,
      statusWord: CLAIM_STATUS_WORD[a.status],
      unresolved: [...a.unresolved],
      ...(r !== undefined
        ? {
            resolved: {
              amplifier: `${r.amplifier.manufacturer} ${r.amplifier.mpn} — audio amplifier`,
              speaker: `${r.speaker.manufacturer} ${r.speaker.mpn} — speaker, ${r.speaker.impedanceOhms} Ω`,
              signalPath: `controller tone signal (${r.controllerSignal.path}) → input coupling capacitor → input resistor → ${r.amplifier.mpn} ${r.amplifier.inputPath} (feedback resistor to ${r.amplifier.outputPosPath}); ${r.amplifier.outputPosPath}/${r.amplifier.outputNegPath} → speaker ${r.speaker.terminalPosPath}/${r.speaker.terminalNegPath}`,
              speakerImpedance: `${r.speaker.impedanceOhms} Ω speaker load — within ${r.amplifier.mpn}'s documented ${r.amplifier.loadMinOhms}–${r.amplifier.loadMaxOhms} Ω range`,
              supplyRelationship: `${r.railVolts} V rail — inside ${r.amplifier.mpn}'s documented ${r.amplifier.supplyMinVolts}–${r.amplifier.supplyMaxVolts} V supply range`,
              outputPowerRelationship: `documented ${r.outputPower.watts} W at ${r.outputPower.atSupplyVolts} V into ${r.outputPower.atLoadOhms} Ω — at or below the speaker's ${r.speaker.ratedPowerWatts} W rated input power`,
              supportComponents: r.support.map(
                (s) => `${s.manufacturer} ${s.mpn} — ${s.label}`,
              ),
              controlStates: r.controlStates.map(
                (c) => `${c.path} tied to ${c.state} — ${c.meaning}`,
              ),
            },
          }
        : {}),
      capabilityNote: AUDIO_CAPABILITY_NOTE,
      notCheckedNote: AUDIO_NOT_CHECKED_NOTE,
    };
  }

  const omittedOrUnresolved = coverage.length + unaccountedIo.length + unrepresentable.length;
  const requiresAttention =
    withheldPower.length > 0 || omittedOrUnresolved > 0 || claims.some((c) => c.status === 'violated');
  // An unproven power chain is BLOCKED, never merely attention-worthy: the design cannot claim a
  // usable power path (defence in depth behind the review gate — condition holds even if review was
  // bypassed). Legacy results carry no powerChain and can never reach 'blocked' from here.
  const overall: DesignOverallState = chainUnproven
    ? 'blocked'
    : requiresAttention
      ? 'requires-attention'
      : 'ready-for-review';

  return {
    status: {
      overall,
      label: OVERALL_LABEL[overall],
      parts: bom.lines.length,
      connections: netlist.nets.length,
      withheld: withheldPower.length,
      omittedOrUnresolved,
    },
    requiredActions,
    parts: bom.lines,
    multiUnitNote: hasAggregate ? MULTI_UNIT_NOTE : undefined,
    connections: netlist.nets.map((net) => ({
      name: net.name,
      pins:
        net.connections.length === 0
          ? '(no pins)'
          : net.connections.map((c) => `${c.component}.${c.pin}`).join(' — '),
    })),
    withheldPower,
    omitted: coverage.map((c) => ({ request: c.request, reason: c.reason })),
    unaccountedIo: unaccountedIo.map((l) => ({ field: l.field, request: l.request, reason: l.reason })),
    unrepresentable,
    designNotes: result.designNotes,
    powerChainNote: result.powerChain !== undefined ? POWER_CHAIN_VOLTAGE_ONLY_NOTE : undefined,
    audio,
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
