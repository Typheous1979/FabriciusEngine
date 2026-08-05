// Controller→amplifier→speaker audio-chain feasibility (#68/#85 slice 2) — the SINGLE SOURCE of the
// audio-path decision, consumed by the recommender's placement/withholding and (through the result)
// the presentation surfaces, so no surface can independently re-decide it (the assessPowerChain
// precedent: that module proves the RAIL exists; this one proves the audio path from a modeled
// controller signal through an exactly-resolved amplifier into an exactly-resolved speaker).
//
// Doctrine (three-valued, fail-closed, ADR-0013):
//   - a requested speaker/amplifier tag is a REQUEST — proof comes only from catalog capability data;
//   - satisfaction requires EXACT resolved parts with complete modeled paths AND evidence for every
//     safety-relevant attribute; category membership alone proves nothing;
//   - a speaker is NEVER driven directly from a controller pin — no amplifier, no speaker placement;
//   - documented operating conditions are compared deterministically or not at all: an output-power
//     figure documented at a different supply or load is NOT scaled, extrapolated, or guessed;
//   - the chain rides the PROVEN rail: an engaged-but-unproven power chain keeps audio `unknown`;
//   - capability ceiling: this proves voltage/impedance/rated-power compatibility of a simple
//     controller-generated TONE path. It asserts nothing about loudness, fidelity, enclosure
//     acoustics, current draw, thermal behavior, or battery life (ADR-0013 §10; SPEC §4), and it
//     never represents music/recorded-audio playback (storage + decoding are unmodeled).
//
// ENGAGEMENT: only the 'speaker' / 'audio-amplifier' function tags engage this assessment. Legacy
// shapes keep their existing behavior byte-identical (no audioChain key on the result).

import type { AudioIntent, Requirements } from '../shared/models/requirements';
import type { Part } from '../shared/models/part';
import type { CheckStatus } from './types';
import type { PowerBlocker } from './power-chain';
import { numericAttr, stringAttr } from './attr/attribute-access';
import { SUPPLY_TOLERANCE_V } from './power-compat';

// ---- catalog capability data (all-or-nothing, evidence required) -----------------------------------

/** A documented output-power operating condition: the figure AND the exact conditions it was
 *  documented at. Comparison is deterministic only when the conditions match the design's. */
export interface AudioOutputCondition {
  watts: number;
  atSupplyVolts: number;
  atLoadOhms: number;
}

/**
 * An amplifier's modeled audio path, read from catalog attributes. ALL attributes — including the
 * evidence citation — are required, or the part has NO modeled audio capability and stays `unknown`:
 *
 *   audio_supply_min / audio_supply_max   accepted supply-voltage range
 *   audio_load_min / audio_load_max       supported speaker-load impedance range
 *   audio_input_path                      the signal-input pin/path (e.g. "IN")
 *   audio_output_pos / audio_output_neg   the speaker-output pins (e.g. "VO+" / "VO-")
 *   audio_power_path / audio_ground_path  supply and ground pins
 *   audio_output_power (+ _supply, _load) a documented output-power operating condition
 *   audio_path_evidence                   the datasheet citation backing the values
 */
export interface AmpAudioPath {
  supplyMinVolts: number;
  supplyMaxVolts: number;
  loadMinOhms: number;
  loadMaxOhms: number;
  inputPath: string;
  outputPosPath: string;
  outputNegPath: string;
  powerPath: string;
  groundPath: string;
  outputPower: AudioOutputCondition;
  evidence: string;
}

export function ampAudioPath(part: Part): AmpAudioPath | undefined {
  const supplyMinVolts = numericAttr(part, 'audio_supply_min');
  const supplyMaxVolts = numericAttr(part, 'audio_supply_max');
  const loadMinOhms = numericAttr(part, 'audio_load_min');
  const loadMaxOhms = numericAttr(part, 'audio_load_max');
  const inputPath = stringAttr(part, 'audio_input_path');
  const outputPosPath = stringAttr(part, 'audio_output_pos');
  const outputNegPath = stringAttr(part, 'audio_output_neg');
  const powerPath = stringAttr(part, 'audio_power_path');
  const groundPath = stringAttr(part, 'audio_ground_path');
  const watts = numericAttr(part, 'audio_output_power');
  const atSupplyVolts = numericAttr(part, 'audio_output_power_supply');
  const atLoadOhms = numericAttr(part, 'audio_output_power_load');
  const evidence = stringAttr(part, 'audio_path_evidence');
  if (
    supplyMinVolts === undefined ||
    supplyMaxVolts === undefined ||
    loadMinOhms === undefined ||
    loadMaxOhms === undefined ||
    inputPath === undefined ||
    outputPosPath === undefined ||
    outputNegPath === undefined ||
    powerPath === undefined ||
    groundPath === undefined ||
    watts === undefined ||
    atSupplyVolts === undefined ||
    atLoadOhms === undefined ||
    evidence === undefined
  ) {
    return undefined;
  }
  return {
    supplyMinVolts,
    supplyMaxVolts,
    loadMinOhms,
    loadMaxOhms,
    inputPath,
    outputPosPath,
    outputNegPath,
    powerPath,
    groundPath,
    outputPower: { watts, atSupplyVolts, atLoadOhms },
    evidence,
  };
}

/**
 * A speaker's modeled audio data: nominal impedance, rated input power, terminal paths, evidence —
 * all required (unknown values remain unknown; an incomplete speaker never satisfies).
 */
export interface SpeakerAudioData {
  impedanceOhms: number;
  ratedPowerWatts: number;
  terminalPosPath: string;
  terminalNegPath: string;
  evidence: string;
}

export function speakerAudioData(part: Part): SpeakerAudioData | undefined {
  const impedanceOhms = numericAttr(part, 'impedance');
  const ratedPowerWatts = numericAttr(part, 'audio_rated_power');
  const terminalPosPath = stringAttr(part, 'audio_terminal_pos');
  const terminalNegPath = stringAttr(part, 'audio_terminal_neg');
  const evidence = stringAttr(part, 'audio_path_evidence');
  if (
    impedanceOhms === undefined ||
    ratedPowerWatts === undefined ||
    terminalPosPath === undefined ||
    terminalNegPath === undefined ||
    evidence === undefined
  ) {
    return undefined;
  }
  return { impedanceOhms, ratedPowerWatts, terminalPosPath, terminalNegPath, evidence };
}

// ---- quantities (unit-aware attribute reads for the support network) -------------------------------

/** Base-unit scaling for the quantities the support network compares. Deterministic and closed:
 *  an unlisted unit yields no quantity (data-absent → unknown), never a guess. */
const UNIT_SCALE: Record<string, { base: string; factor: number }> = {
  'Ω': { base: 'Ω', factor: 1 },
  'kΩ': { base: 'Ω', factor: 1e3 },
  'mΩ': { base: 'Ω', factor: 1e-3 },
  F: { base: 'F', factor: 1 },
  'µF': { base: 'F', factor: 1e-6 },
  nF: { base: 'F', factor: 1e-9 },
  pF: { base: 'F', factor: 1e-12 },
};

interface Quantity {
  base: string;
  value: number;
}

/** A part attribute as a base-unit quantity, or undefined when absent/unitless/unscalable. */
export function quantityAttr(part: Part, key: string): Quantity | undefined {
  const attr = part.attributes.find((a) => a.key.toLowerCase() === key.toLowerCase());
  if (attr === undefined || typeof attr.value !== 'number' || attr.unit === null) {
    return undefined;
  }
  const scale = UNIT_SCALE[attr.unit];
  if (scale === undefined) {
    return undefined;
  }
  return { base: scale.base, value: attr.value * scale.factor };
}

export function sameQuantity(a: Quantity, b: Quantity): boolean {
  if (a.base !== b.base) return false;
  const magnitude = Math.max(Math.abs(a.value), Math.abs(b.value));
  return magnitude === 0 ? true : Math.abs(a.value - b.value) / magnitude < 1e-9;
}

const fmtOhms = (ohms: number): string =>
  ohms >= 1000 ? `${parseFloat((ohms / 1000).toPrecision(6))} kΩ` : `${parseFloat(ohms.toPrecision(6))} Ω`;
const fmtFarads = (farads: number): string => `${parseFloat((farads * 1e6).toPrecision(6))} µF`;

/** One value in the label the humans (and the BOM roles) see. */
export function formatQuantity(q: Quantity): string {
  return q.base === 'Ω' ? fmtOhms(q.value) : fmtFarads(q.value);
}

// ---- the required application support network (consultant correction) ------------------------------

export const SUPPORT_KEYS = [
  'input-resistor',
  'feedback-resistor',
  'input-coupling-capacitor',
  'bypass-capacitor',
  'supply-decoupling-capacitor',
  'bulk-decoupling-capacitor',
] as const;
export type SupportKey = (typeof SUPPORT_KEYS)[number];

/** One component of the amplifier's application circuit: the exact value the datasheet topology
 *  needs, the catalog category + attribute it must resolve through, and whether the datasheet makes
 *  it REQUIRED for operation or recommends it for performance only. */
export interface SupportRequirement {
  key: SupportKey;
  label: string;
  category: 'resistor' | 'capacitor';
  attrKey: 'resistance' | 'capacitance';
  quantity: Quantity;
  required: boolean;
}

/**
 * The amplifier's modeled application support network (the selected datasheet topology), read from
 * catalog attributes — all-or-nothing like every capability, so a bare IC with no modeled network
 * can never satisfy:
 *
 *   audio_input_resistor / audio_feedback_resistor      the gain network (RI / RF)
 *   audio_input_coupling_cap                            CI (input dc-bias coupling)
 *   audio_bypass_path + audio_bypass_cap                the midrail BYPASS pin and its CB
 *   audio_supply_decoupling_cap                         CS (high-frequency supply decoupling)
 *   audio_bulk_decoupling_cap                           OPTIONAL: the recommended bulk electrolytic
 *   audio_mode_path/_state/_state_meaning               the deterministic SE/BTL strap
 *   audio_shutdown_path/_state/_state_meaning           the deterministic SHUTDOWN strap
 *   audio_support_evidence                              the application-circuit citation
 */
export interface AmpSupportNetwork {
  requirements: SupportRequirement[];
  bypassPath: string;
  modePath: string;
  modeState: string;
  modeMeaning: string;
  shutdownPath: string;
  shutdownState: string;
  shutdownMeaning: string;
  evidence: string;
}

const SUPPORT_LABEL: Record<SupportKey, (value: string) => string> = {
  'input-resistor': (v) => `input resistor (RI, ${v})`,
  'feedback-resistor': (v) => `feedback resistor (RF, ${v})`,
  'input-coupling-capacitor': (v) => `input coupling capacitor (CI, ${v})`,
  'bypass-capacitor': (v) => `midrail bypass capacitor (CB, ${v})`,
  'supply-decoupling-capacitor': (v) => `supply decoupling capacitor (CS, ${v})`,
  'bulk-decoupling-capacitor': (v) => `bulk supply decoupling capacitor (${v}, recommended)`,
};

const SUPPORT_ATTR: Record<SupportKey, { attr: string; category: 'resistor' | 'capacitor'; attrKey: 'resistance' | 'capacitance'; required: boolean }> = {
  'input-resistor': { attr: 'audio_input_resistor', category: 'resistor', attrKey: 'resistance', required: true },
  'feedback-resistor': { attr: 'audio_feedback_resistor', category: 'resistor', attrKey: 'resistance', required: true },
  'input-coupling-capacitor': { attr: 'audio_input_coupling_cap', category: 'capacitor', attrKey: 'capacitance', required: true },
  'bypass-capacitor': { attr: 'audio_bypass_cap', category: 'capacitor', attrKey: 'capacitance', required: true },
  'supply-decoupling-capacitor': { attr: 'audio_supply_decoupling_cap', category: 'capacitor', attrKey: 'capacitance', required: true },
  'bulk-decoupling-capacitor': { attr: 'audio_bulk_decoupling_cap', category: 'capacitor', attrKey: 'capacitance', required: false },
};

export function ampSupportNetwork(part: Part): AmpSupportNetwork | undefined {
  const requirements: SupportRequirement[] = [];
  for (const key of SUPPORT_KEYS) {
    const spec = SUPPORT_ATTR[key];
    const quantity = quantityAttr(part, spec.attr);
    if (quantity === undefined) {
      if (!spec.required) continue; // the recommended bulk capacitor is optional in the model too
      return undefined;
    }
    requirements.push({
      key,
      label: SUPPORT_LABEL[key](formatQuantity(quantity)),
      category: spec.category,
      attrKey: spec.attrKey,
      quantity,
      required: spec.required,
    });
  }
  const bypassPath = stringAttr(part, 'audio_bypass_path');
  const modePath = stringAttr(part, 'audio_mode_path');
  const modeState = stringAttr(part, 'audio_mode_state');
  const modeMeaning = stringAttr(part, 'audio_mode_state_meaning');
  const shutdownPath = stringAttr(part, 'audio_shutdown_path');
  const shutdownState = stringAttr(part, 'audio_shutdown_state');
  const shutdownMeaning = stringAttr(part, 'audio_shutdown_state_meaning');
  const evidence = stringAttr(part, 'audio_support_evidence');
  if (
    bypassPath === undefined ||
    modePath === undefined ||
    modeState === undefined ||
    modeMeaning === undefined ||
    shutdownPath === undefined ||
    shutdownState === undefined ||
    shutdownMeaning === undefined ||
    evidence === undefined
  ) {
    return undefined;
  }
  return {
    requirements,
    bypassPath,
    modePath,
    modeState,
    modeMeaning,
    shutdownPath,
    shutdownState,
    shutdownMeaning,
    evidence,
  };
}

/** A controller's modeled tone-signal capability (audio_tone_out + its evidence). Without it the
 *  controller signal is UNMODELED and the chain stays unknown — never inferred from the family. */
export function controllerToneCapability(part: Part): { path: string; evidence: string } | undefined {
  const path = stringAttr(part, 'audio_tone_out');
  const evidence = stringAttr(part, 'audio_tone_out_evidence');
  if (path === undefined || evidence === undefined) {
    return undefined;
  }
  return { path, evidence };
}

// ---- the assessment --------------------------------------------------------------------------------

/** The satisfied chain's resolved identities and verified relationships — what placement wires and
 *  presentation shows. Present exactly when the chain is satisfied. */
export interface AudioResolved {
  amplifier: {
    mpn: string;
    manufacturer: string;
    inputPath: string;
    outputPosPath: string;
    outputNegPath: string;
    powerPath: string;
    groundPath: string;
    supplyMinVolts: number;
    supplyMaxVolts: number;
    loadMinOhms: number;
    loadMaxOhms: number;
    evidence: string;
  };
  speaker: {
    mpn: string;
    manufacturer: string;
    impedanceOhms: number;
    ratedPowerWatts: number;
    terminalPosPath: string;
    terminalNegPath: string;
    evidence: string;
  };
  controllerSignal: { path: string; evidence: string };
  railVolts: number;
  outputPower: AudioOutputCondition;
  /** The resolved application support network (consultant correction): every placed component's
   *  exact identity, labeled with its datasheet role/value, required vs recommended flagged. */
  support: { key: SupportKey; label: string; mpn: string; manufacturer: string; required: boolean }[];
  /** The deterministic control-pin straps (SE/BTL, SHUTDOWN) and what each state means. */
  controlStates: { path: string; state: string; meaning: string }[];
}

export interface AudioChainAssessment {
  /** False when nothing audio engaged the assessment — nothing below applies. */
  engaged: boolean;
  /** violated > unknown > satisfied (worst engaged condition). */
  status: CheckStatus;
  /** Novice-readable unresolved lines (empty when satisfied). */
  unresolved: string[];
  /** The GATE-BLOCKING conditions (operator Tests B/C): the intent-derived classes — unsupported
   *  requested capability, forbidden support hardware, and the direct-drive violation — each with a
   *  stable code, ownership, and condition-specific remediation. Deliberately NOT every unresolved
   *  line: generic catalog gaps (missing parts/evidence) stay non-blocking honest omissions. */
  blockers: PowerBlocker[];
  /** Present exactly when satisfied. */
  resolved?: AudioResolved;
}

/** Engagement: the audio function tags OR a structured audio intent — never io counts or notes. */
export function audioChainEngaged(req: Requirements): boolean {
  return (
    req.functions.includes('speaker') ||
    req.functions.includes('audio-amplifier') ||
    req.audio !== undefined
  );
}

// ---- intent-derived blockers (operator Tests B/C) --------------------------------------------------

const CAPABILITY_REMEDIATION =
  'Change the request to simple tones, or allow a supported playback architecture (storage and decoding hardware) to be represented.';
const FORBIDDEN_REMEDIATION = 'Change to simple tones, or allow a supported playback architecture.';
const DIRECT_DRIVE_REMEDIATION =
  'The catalog evidence supports driving this speaker only through an amplifier — allow an amplifier stage, or choose different audio hardware.';

/**
 * The REQUIREMENTS-DECIDABLE audio intent blockers (pure over the Requirements — the review model's
 * sync layer, mirroring powerChainReviewBlockers): a requested capability the hardware model cannot
 * satisfy, and support hardware the person explicitly forbade. The catalog-verified direct-drive
 * blocker arrives separately through the eligibility preflight (it names resolved parts).
 */
export function audioIntentReviewBlockers(req: Requirements): PowerBlocker[] {
  const intent = req.audio;
  const out: PowerBlocker[] = [];
  if (intent?.capability === 'music-playback' || intent?.capability === 'voice') {
    const what =
      intent.capability === 'voice' ? 'voice audio' : 'music/recorded-audio (MP3/WAV) playback';
    out.push({
      code: 'audio-capability-unsupported',
      ownership: 'catalog-resolvable',
      message: `${what} was requested, but an amplifier and a speaker satisfy only the physical output stage — storage, decoding, and stream-source hardware are not represented, so the playback request stays unsatisfied`,
      remediation: CAPABILITY_REMEDIATION,
    });
    if ((intent.forbiddenSupport?.length ?? 0) > 0) {
      out.push({
        code: 'audio-support-forbidden',
        ownership: 'design-incompatible',
        message: `the requested playback needs storage/decoding support hardware that was explicitly forbidden (${(intent.forbiddenSupport ?? []).join(', ')}) — the arrangement cannot work as requested, and the forbidden hardware will not be invented`,
        remediation: FORBIDDEN_REMEDIATION,
      });
    }
  }
  return out;
}

export interface AudioChainInputs {
  /** The design's selected controller board (the only tone-signal source a claim can be about). */
  mcuPart?: Part;
  /** The resolved amplifier candidate (exact catalog entry), when the catalog has one. */
  amplifier?: Part;
  /** The resolved speaker candidate (exact catalog entry), when the catalog has one. */
  speaker?: Part;
  /** False when the source→rail power chain is engaged and NOT satisfied: audio never claims a
   *  path on a rail whose own existence is unproven. */
  railProven: boolean;
  /** The resolved application support components (SupportKey → exact catalog part), from the
   *  caller's catalog walk (resolveAudioSupport). Absent/incomplete required entries ⇒ unknown. */
  support?: ReadonlyMap<SupportKey, Part>;
}

/**
 * Assess the controller→amplifier→speaker chain. Pure and synchronous like every check: part
 * resolution happens in the caller (the recommender's catalog walk). Never places, never guesses —
 * it records what is PROVEN, what is IMPOSSIBLE, and what is UNKNOWN.
 */
export function assessAudioChain(req: Requirements, inputs: AudioChainInputs): AudioChainAssessment {
  if (!audioChainEngaged(req)) {
    return { engaged: false, status: 'satisfied', unresolved: [], blockers: [] };
  }

  const intent: AudioIntent | undefined = req.audio;
  const violations: string[] = [];
  const unknowns: string[] = [];
  const blockers: PowerBlocker[] = [];

  // Intent-derived capability blockers (operator Test C): a music/voice request is never satisfied
  // by the physical output stage; explicitly forbidden support hardware makes it design-
  // incompatible. Same wording as the review's sync layer (single-sourced above).
  for (const blocker of audioIntentReviewBlockers(req)) {
    blockers.push(blocker);
    if (blocker.ownership === 'design-incompatible') {
      violations.push(blocker.message);
    } else {
      unknowns.push(blocker.message);
    }
  }

  // The explicit direct-drive claim (operator Test B): "connected directly to a GPIO pin", or an
  // amplifier explicitly refused. The refusal is BINDING — no amplifier is resolved or invented —
  // and no catalog evidence models a direct controller→speaker arrangement, so the design AS
  // DESCRIBED is proven incompatible (violated), never merely unknown.
  const directClaim = intent?.directToController === true || intent?.amplifierRefused === true;

  // The amplifier: a speaker is never driven directly from a controller pin, so the amplifier is a
  // REQUIRED element of every buildable audio path (no catalog evidence models a direct
  // arrangement). Skipped entirely under a direct claim — reporting "no amplifier is available"
  // beside an explicit refusal would misstate the refusal as a catalog gap.
  const amp = directClaim ? undefined : inputs.amplifier;
  const ampPath = amp === undefined ? undefined : ampAudioPath(amp);
  if (!directClaim) {
    if (amp === undefined) {
      unknowns.push(
        intent?.amplifierPart !== undefined
          ? `the named amplifier "${intent.amplifierPart}" does not resolve to an exact catalog part — nothing was substituted`
          : 'no audio amplifier is available in the catalog — a speaker is never driven directly from a controller pin, so the audio path cannot be built',
      );
    } else if (ampPath === undefined) {
      unknowns.push(
        `${amp.mpn} has no fully modeled audio path in the catalog (supply range, supported load range, signal input, speaker outputs, power and ground paths, a documented output-power operating condition, and evidence are all required)`,
      );
    }
  }

  // The application support network (consultant correction): the amplifier's datasheet topology —
  // gain network, input coupling, midrail bypass, supply decoupling, deterministic control-pin
  // states — must be MODELED, and every REQUIRED component must resolve to an exact catalog part.
  // A bare amplifier IC with no modeled network, or a network the catalog cannot serve, is a
  // catalog-resolvable unknown: the circuit cannot be built, so nothing is placed.
  const network = amp !== undefined && ampPath !== undefined ? ampSupportNetwork(amp) : undefined;
  if (amp !== undefined && ampPath !== undefined && network === undefined) {
    unknowns.push(
      `${amp.mpn} has no fully modeled application support network in the catalog (gain resistors, input coupling, midrail bypass, supply decoupling, deterministic SE/BTL and SHUTDOWN states, and evidence are all required — a bare amplifier IC cannot be placed)`,
    );
  }
  if (network !== undefined) {
    for (const requirement of network.requirements) {
      if (requirement.required && inputs.support?.get(requirement.key) === undefined) {
        unknowns.push(
          `the datasheet-required ${requirement.label} does not resolve to an exact catalog part — the application circuit cannot be built`,
        );
      }
    }
  }

  // The speaker: exact resolution + complete safety-relevant data. A NAMED speaker resolves by
  // exact identity or not at all — never a category substitute.
  const speaker = inputs.speaker;
  const speakerData = speaker === undefined ? undefined : speakerAudioData(speaker);
  if (speaker === undefined) {
    unknowns.push(
      intent?.speakerPart !== undefined
        ? `the named speaker "${intent.speakerPart}" does not resolve to an exact catalog part — nothing was substituted`
        : 'no speaker is available in the catalog',
    );
  } else if (speakerData === undefined) {
    unknowns.push(
      `${speaker.mpn} lacks catalog audio evidence (nominal impedance, rated input power, terminal paths, and evidence are all required)`,
    );
  }

  // The controller signal: a capability the catalog actually models — never inferred from a family
  // name or category text.
  const tone = inputs.mcuPart === undefined ? undefined : controllerToneCapability(inputs.mcuPart);
  if (inputs.mcuPart === undefined) {
    unknowns.push('no controller board is selected — the tone-signal source cannot be verified');
  } else if (tone === undefined) {
    unknowns.push(
      `${inputs.mcuPart.mpn} has no modeled tone-signal output in the catalog — the controller signal cannot be verified`,
    );
  }

  // The direct-drive violation (operator Test B): built AFTER the resolutions so the explanation
  // names the modeled signal output and the exact speaker where they resolved.
  if (directClaim) {
    const mcuName = inputs.mcuPart?.mpn ?? 'the controller';
    const toneDesc = tone !== undefined ? `modeled tone-signal output (${tone.path})` : 'signal output';
    const spkName = speaker?.mpn ?? intent?.speakerPart ?? 'the speaker';
    const spkZ = speakerData !== undefined ? ` ${speakerData.impedanceOhms} Ω` : '';
    const refusalTail =
      intent?.amplifierRefused === true
        ? ', and the amplifier was explicitly refused'
        : ', and the described arrangement bypasses any amplifier';
    const message = `${mcuName}'s ${toneDesc} is a logic-level signal that cannot directly drive the ${spkName}${spkZ} speaker — no catalog evidence supports a direct controller-to-speaker arrangement${refusalTail}; the design as described cannot work`;
    blockers.push({
      code: 'audio-direct-drive-violated',
      ownership: 'design-incompatible',
      message,
      remediation: DIRECT_DRIVE_REMEDIATION,
    });
    violations.push(message);
  }

  // The rail the amplifier would run from: declared, and proven where the power chain is engaged.
  // An ABSENT rail is exactly as unproven as an unspecified one: the audio chain needs a rail it
  // can compare against, and a direct-input design declares none.
  const declaredRail = req.supply.railVolts;
  const railKnown = declaredRail !== undefined && declaredRail > 0;
  /** Safe to read ONLY under `railKnown` — never treated as a real 0 V rail. */
  const rail = declaredRail ?? 0;
  if (!railKnown) {
    unknowns.push('the supply rail voltage is not established, so the amplifier supply cannot be verified');
  } else if (!inputs.railProven) {
    unknowns.push(
      'the supply rail itself is not proven (see the power-chain conditions) — the audio path is not assessed on an unproven rail',
    );
  }

  // Proven relationships — decidable only where the data above exists.
  if (ampPath !== undefined && amp !== undefined && railKnown) {
    if (rail < ampPath.supplyMinVolts || rail > ampPath.supplyMaxVolts) {
      violations.push(
        `the ${rail}V rail is outside ${amp.mpn}'s documented ${ampPath.supplyMinVolts}-${ampPath.supplyMaxVolts}V supply range (${ampPath.evidence})`,
      );
    }
  }
  if (ampPath !== undefined && amp !== undefined && speakerData !== undefined && speaker !== undefined) {
    if (
      speakerData.impedanceOhms < ampPath.loadMinOhms ||
      speakerData.impedanceOhms > ampPath.loadMaxOhms
    ) {
      violations.push(
        `${speaker.mpn} is a ${speakerData.impedanceOhms}Ω speaker but ${amp.mpn} supports ${ampPath.loadMinOhms}-${ampPath.loadMaxOhms}Ω loads (${ampPath.evidence})`,
      );
    } else if (rail > 0 && inputs.railProven) {
      // The output-power comparison: deterministic ONLY when the documented condition matches the
      // design's rail and speaker load. A figure documented elsewhere is never scaled or guessed.
      const cond = ampPath.outputPower;
      const comparable =
        railKnown &&
        Math.abs(cond.atSupplyVolts - rail) <= SUPPLY_TOLERANCE_V &&
        cond.atLoadOhms === speakerData.impedanceOhms;
      if (!comparable) {
        unknowns.push(
          `${amp.mpn}'s documented output-power condition (${cond.watts}W at ${cond.atSupplyVolts}V into ${cond.atLoadOhms}Ω) cannot be deterministically compared to the ${rail}V rail and the ${speakerData.impedanceOhms}Ω speaker — operating conditions are never scaled or extrapolated`,
        );
      } else if (cond.watts > speakerData.ratedPowerWatts) {
        violations.push(
          `${amp.mpn}'s documented ${cond.watts}W output at ${cond.atSupplyVolts}V into ${cond.atLoadOhms}Ω exceeds ${speaker.mpn}'s ${speakerData.ratedPowerWatts}W rated input power (${speakerData.evidence})`,
        );
      }
    }
  }

  const unresolved = [...violations, ...unknowns];
  if (violations.length > 0) {
    return { engaged: true, status: 'violated', unresolved, blockers };
  }
  if (unknowns.length > 0) {
    return { engaged: true, status: 'unknown', unresolved, blockers };
  }

  if (
    amp === undefined ||
    ampPath === undefined ||
    speaker === undefined ||
    speakerData === undefined ||
    tone === undefined ||
    network === undefined
  ) {
    // Unreachable: each absence pushed an unknown above. Kept as a fail-closed backstop (and the
    // narrowing the resolved payload below relies on).
    return {
      engaged: true,
      status: 'unknown',
      unresolved: ['the audio path could not be fully resolved against the catalog'],
      blockers,
    };
  }

  // Satisfied: every element resolved, every relationship proven. The resolved payload is what the
  // recommender wires and the presentation shows — catalog identities and modeled paths only.
  const resolved: AudioResolved = {
    amplifier: {
      mpn: amp.mpn,
      manufacturer: amp.manufacturer,
      inputPath: ampPath.inputPath,
      outputPosPath: ampPath.outputPosPath,
      outputNegPath: ampPath.outputNegPath,
      powerPath: ampPath.powerPath,
      groundPath: ampPath.groundPath,
      supplyMinVolts: ampPath.supplyMinVolts,
      supplyMaxVolts: ampPath.supplyMaxVolts,
      loadMinOhms: ampPath.loadMinOhms,
      loadMaxOhms: ampPath.loadMaxOhms,
      evidence: ampPath.evidence,
    },
    speaker: {
      mpn: speaker.mpn,
      manufacturer: speaker.manufacturer,
      impedanceOhms: speakerData.impedanceOhms,
      ratedPowerWatts: speakerData.ratedPowerWatts,
      terminalPosPath: speakerData.terminalPosPath,
      terminalNegPath: speakerData.terminalNegPath,
      evidence: speakerData.evidence,
    },
    controllerSignal: tone,
    railVolts: rail,
    outputPower: ampPath.outputPower,
    support: network.requirements.flatMap((r) => {
      const part = inputs.support?.get(r.key);
      return part === undefined
        ? [] // only an unresolved RECOMMENDED component can reach here (required ones blocked above)
        : [{ key: r.key, label: r.label, mpn: part.mpn, manufacturer: part.manufacturer, required: r.required }];
    }),
    controlStates: [
      { path: network.modePath, state: network.modeState, meaning: network.modeMeaning },
      { path: network.shutdownPath, state: network.shutdownState, meaning: network.shutdownMeaning },
    ],
  };
  return { engaged: true, status: 'satisfied', unresolved: [], blockers: [], resolved };
}
