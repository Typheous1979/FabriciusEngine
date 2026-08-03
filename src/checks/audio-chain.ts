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

import type { Requirements } from '../shared/models/requirements';
import type { Part } from '../shared/models/part';
import type { CheckStatus } from './types';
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
}

export interface AudioChainAssessment {
  /** False when no audio function tag engaged the assessment — nothing below applies. */
  engaged: boolean;
  /** violated > unknown > satisfied (worst engaged condition). */
  status: CheckStatus;
  /** Novice-readable unresolved lines (empty when satisfied). */
  unresolved: string[];
  /** Present exactly when satisfied. */
  resolved?: AudioResolved;
}

/** Engagement is decided ONLY by the audio function tags — never by io counts or notes. */
export function audioChainEngaged(req: Requirements): boolean {
  return req.functions.includes('speaker') || req.functions.includes('audio-amplifier');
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
}

/**
 * Assess the controller→amplifier→speaker chain. Pure and synchronous like every check: part
 * resolution happens in the caller (the recommender's catalog walk). Never places, never guesses —
 * it records what is PROVEN, what is IMPOSSIBLE, and what is UNKNOWN.
 */
export function assessAudioChain(req: Requirements, inputs: AudioChainInputs): AudioChainAssessment {
  if (!audioChainEngaged(req)) {
    return { engaged: false, status: 'satisfied', unresolved: [] };
  }

  const violations: string[] = [];
  const unknowns: string[] = [];

  // The amplifier: a speaker is never driven directly from a controller pin, so the amplifier is a
  // REQUIRED element of every audio path (no catalog evidence models a direct arrangement).
  const amp = inputs.amplifier;
  const ampPath = amp === undefined ? undefined : ampAudioPath(amp);
  if (amp === undefined) {
    unknowns.push(
      'no audio amplifier is available in the catalog — a speaker is never driven directly from a controller pin, so the audio path cannot be built',
    );
  } else if (ampPath === undefined) {
    unknowns.push(
      `${amp.mpn} has no fully modeled audio path in the catalog (supply range, supported load range, signal input, speaker outputs, power and ground paths, a documented output-power operating condition, and evidence are all required)`,
    );
  }

  // The speaker: exact resolution + complete safety-relevant data.
  const speaker = inputs.speaker;
  const speakerData = speaker === undefined ? undefined : speakerAudioData(speaker);
  if (speaker === undefined) {
    unknowns.push('no speaker is available in the catalog');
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

  // The rail the amplifier would run from: declared, and proven where the power chain is engaged.
  const rail = req.supply.railVolts;
  if (rail <= 0) {
    unknowns.push('the supply rail voltage is not established, so the amplifier supply cannot be verified');
  } else if (!inputs.railProven) {
    unknowns.push(
      'the supply rail itself is not proven (see the power-chain conditions) — the audio path is not assessed on an unproven rail',
    );
  }

  // Proven relationships — decidable only where the data above exists.
  if (ampPath !== undefined && amp !== undefined && rail > 0) {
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
    return { engaged: true, status: 'violated', unresolved };
  }
  if (unknowns.length > 0) {
    return { engaged: true, status: 'unknown', unresolved };
  }

  if (
    amp === undefined ||
    ampPath === undefined ||
    speaker === undefined ||
    speakerData === undefined ||
    tone === undefined
  ) {
    // Unreachable: each absence pushed an unknown above. Kept as a fail-closed backstop (and the
    // narrowing the resolved payload below relies on).
    return {
      engaged: true,
      status: 'unknown',
      unresolved: ['the audio path could not be fully resolved against the catalog'],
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
  };
  return { engaged: true, status: 'satisfied', unresolved: [], resolved };
}
