// TrivialRecommender — the M1 implementation of the Recommender contract (ADR-0001). Deterministic,
// hardcoded logic: it maps a Requirements object onto real, catalog-resolvable parts and emits a
// schema-valid BillOfMaterials + Netlist. It does NOT judge whether the picks are *appropriate* —
// that semantic-quality work is M3, governed by the eval harness. M1's bar is schema-validity.
//
// ADR-0010 shape: `plan()` first builds a natural-language `rationale` (the "reason in prose" step)
// and then serializes the structured decision into the typed schema. `recommend()` returns the
// {bom, netlist} contract subset. In M3 the prose step becomes a real LlmClient.complete() call and
// serialization an extractStructured() call; the seam is already in place here.

import type {
  Requirements,
  FunctionTag,
  IoCounts,
  Part,
  BillOfMaterials,
  BomLine,
  NetlistComponent,
  Pin,
  Net,
  NetConnection,
  UnaccountedIo,
} from '../../shared/models';
import { auditUnaccountedIo, AUDITED_IO_FIELDS, CATEGORY_IO_CONSUMPTION } from '../../shared/models';
import {
  FUNCTION_ALLOWED_CATEGORIES,
  mcuIntrinsicReason,
  partCategoryOf,
  type PartCategory,
} from '../../shared/models/part-category';
import { MCU_QUERIES } from '../../shared/models/mcu-queries';
import { numericAttr } from '../../checks/attr/attribute-access';
import { candidateRails, assessPowerCompat } from '../../checks/power-compat';
import { assessPowerChain, type PowerChainAssessment } from '../../checks/power-chain';
import {
  assessAudioChain,
  audioChainEngaged,
  ampAudioPath,
  ampSupportNetwork,
  speakerAudioData,
  quantityAttr,
  sameQuantity,
  type AudioChainAssessment,
  type SupportKey,
} from '../../checks/audio-chain';
import type { ComponentSearchProvider } from '../search/component-search-provider';
import { isExactPartMatch } from '../../shared/models/exact-part-identity';
import type { Recommender, RecommendationResult, UnmetRequest, WithheldPowerConnection } from './recommender';
import { validateArtifact } from './validate';
import { WIRING_REGISTRY, MCU_PINS, RESISTOR_PINS, type WireContext } from './wiring';

/** A prose rationale plus the serialized artifacts (ADR-0010). Superset of RecommendationResult. */
export interface RecommendationPlan extends RecommendationResult {
  rationale: string;
}

// Selection (catalog-driven, ADR-0014). Function tags resolve through the controlled PartCategory
// vocabulary (FUNCTION_ALLOWED_CATEGORIES -> provider.searchByCategory), retiring the old free-text
// FUNCTION_QUERIES; resistors likewise via the 'resistor' category. A tag with no category mapping is
// not-applicable and skipped (sparsity first-class).
//
// MCU selection is DATA-driven via MCU_QUERIES (src/shared/models/mcu-queries.ts) — a family-keyed
// free-text query, imported above; adding a family is a fixture + an entry there, not a change here (#30).
const RESISTOR_CATEGORY: PartCategory = 'resistor';

// Per-function count source (#2 honest aggregate): the io field that carries a peripheral's multiplicity,
// so the BOM line shows the requested ×N while the netlist wires ONE representative. NOT vocabulary — a
// recommender-internal heuristic; an unmapped function (or a 0 count) defaults to 1.
const FUNCTION_IO_FIELD: Partial<Record<FunctionTag, keyof IoCounts>> = {
  button: 'digitalIn',
  'display-led': 'digitalOut',
  relay: 'digitalOut',
};

function requestedCount(req: Requirements, fn: FunctionTag): number {
  // #50: an explicit per-tag attribution wins — extraction said HOW MANY of this part were asked for,
  // so a shared io field can no longer multiply this tag's part (the door-alarm shape: 2 door sensors +
  // 1 button merged to digitalIn:3 must never yield 3 pushbuttons). ABSENT functionCounts falls through
  // to the legacy io-field heuristic byte-for-byte (the eval-compat contract).
  const attributed = req.functionCounts?.[fn];
  if (attributed !== undefined) {
    return attributed;
  }
  const field = FUNCTION_IO_FIELD[fn];
  return field ? Math.max(1, req.io[field]) : 1;
}

interface Selected {
  ref: string;
  kind: string;
  part: Part;
  role: string;
  pins: () => Pin[];
  quantity?: number; // BOM quantity for an honest aggregate (#2); undefined => 1. The netlist wires ONE.
}
/**
 * A selected peripheral: its resolved PartCategory (the WIRING_REGISTRY key), the main part, and any
 * template-declared support parts (e.g. an LED's series resistor). Sensors/LEDs/relays are uniform
 * here — the per-category wiring lives in the template, not in serialize().
 */
interface Peripheral {
  category: PartCategory;
  main: Selected;
  support: Selected[];
}
/** A declared I²C bus and its two pull-up resistors (SDA + SCL), tied to the VCC rail. */
interface I2cBus {
  index: number;
  sdaPullup: Selected;
  sclPullup: Selected;
}
interface Selection {
  mcu: Selected | null;
  peripherals: Peripheral[];
  i2cBuses: I2cBus[];
  coverage: UnmetRequest[];
  unaccountedIo: UnaccountedIo[];
  /** Power-source hardware (#68 slice 1): holder + regulator, placed ONLY when the captured source
   *  and an exactly-named transition claim PROVED the chain (never fabricated from a bare rail). */
  powerHardware: Selected[];
  /** The chain verdict computed at selection time (part resolution is async) — serialize() reuses it
   *  so placement and withholding can never diverge from the assessment. */
  powerChain: PowerChainAssessment;
  /** Audio-output hardware (#68/#85 slice 2): amplifier + speaker, placed ONLY when the audio chain
   *  proved SATISFIED (checks/audio-chain.ts) — a speaker is never wired without its proven
   *  amplifier path, and never directly to a controller pin. */
  audioHardware: Selected[];
  /** The audio-chain verdict computed at selection time — serialize() and coverage reuse it so
   *  placement, omission, and the disclosure can never diverge from the assessment. */
  audioChain: AudioChainAssessment;
  /** The amplifier's placed application support components (consultant correction), keyed by their
   *  datasheet role — serialize() wires each into its exact topology position. */
  audioSupport: { key: SupportKey; sel: Selected }[];
  /** The resolved-but-not-necessarily-placed audio candidates, for the honest coverage reasons. */
  audioParts: { amplifier: Part | null; speaker: Part | null };
}

function refAllocator() {
  const counts: Record<string, number> = {};
  return (prefix: string): string => {
    counts[prefix] = (counts[prefix] ?? 0) + 1;
    return `${prefix}${counts[prefix]}`;
  };
}

async function first(provider: ComponentSearchProvider, query: string): Promise<Part | null> {
  const hits = await provider.search(query);
  return hits[0] ?? null;
}

/**
 * First catalog part in ANY of the allowed categories (many-to-many), via the structured category
 * query. Categories are tried in order; the first one with a hit wins (e.g. temperature ->
 * ['temperature-sensor','temp-humidity-sensor'] takes a temperature-only sensor if present, else a
 * temp+humidity part). Exact controlled-vocabulary match — not free-text.
 */
async function firstInCategory(
  provider: ComponentSearchProvider,
  categories: readonly PartCategory[],
): Promise<Part | null> {
  for (const category of categories) {
    const hits = await provider.searchByCategory(category);
    if (hits[0]) {
      return hits[0];
    }
  }
  return null;
}

/**
 * The board/MCU resolution — EXPORTED as the single source shared with the generation-eligibility
 * preflight (src/application/generation-eligibility.ts), so the gate can never resolve a different
 * board than the recommender would select. Named part first (exact mpn), else the family's
 * MCU_QUERIES lookup; 'none' resolves nothing.
 */
/**
 * EXACT controller identity only — no family fallback (operator live review of PR #93). Knowing
 * the FAMILY is not knowing the PART: resolving "an ESP32" to ESP32-WROOM-32 and then applying
 * that module's VDD limits invents an identity the person never gave, and decides a safety
 * question against a board they may not own. Part-specific electrical evidence must come through
 * THIS resolver; `resolveMcuPart` below keeps the family fallback for BOM placement, where the
 * substitution is declared honestly on the omission surface.
 */
export async function resolveExactMcuPart(
  req: Requirements,
  provider: ComponentSearchProvider,
): Promise<Part | null> {
  if (req.mcu.part === undefined) return null;
  return (await provider.resolveExact(req.mcu.part)) ?? null;
}

export async function resolveMcuPart(
  req: Requirements,
  provider: ComponentSearchProvider,
): Promise<Part | null> {
  if (req.mcu.part) {
    // Exact IDENTITY, not raw string equality: "Espressif ESP32-WROOM-32" names the same part as
    // "ESP32-WROOM-32" (shared resolver — normalization + manufacturer prefix, never fuzzy).
    const exact = await provider.resolveExact(req.mcu.part);
    if (exact) return exact;
  }
  if (req.mcu.family !== 'none') {
    const q = MCU_QUERIES[req.mcu.family];
    if (q) return first(provider, q);
  }
  return null;
}

/**
 * Resolve every EXACTLY-NAMED `via:'part'` converter claim through the shared exact-identity
 * resolver, keyed by the claim's own wording. EXPORTED as the single source shared with the
 * generation-eligibility preflight — the gate and the recommender can never resolve differently.
 * Unnamed, ambiguous, or unresolvable claims simply stay out of the map (the assessor keeps them
 * `unknown`); nothing is fabricated here.
 */
export async function resolveConverterClaims(
  req: Requirements,
  provider: ComponentSearchProvider,
): Promise<Map<string, Part>> {
  const converters = new Map<string, Part>();
  for (const claim of req.supply.transitions ?? []) {
    if (claim.via === 'part' && claim.part !== undefined && !converters.has(claim.part)) {
      const exact = await provider.resolveExact(claim.part);
      if (exact) converters.set(claim.part, exact);
    }
  }
  return converters;
}

/**
 * Resolve the amplifier's REQUIRED (and recommended) application support components to exact
 * catalog parts (consultant correction, PR #91): each entry of the amplifier's modeled support
 * network (checks/audio-chain.ts ampSupportNetwork) resolves through its controlled category by an
 * exact unit-aware value match — never a nearest value, never a generic stand-in. EXPORTED as the
 * single source shared with any preflight consumer and the tests. An amplifier without a modeled
 * network resolves nothing (the assessor keeps it unknown).
 */
export async function resolveAudioSupport(
  amp: Part,
  provider: ComponentSearchProvider,
): Promise<Map<SupportKey, Part>> {
  const resolved = new Map<SupportKey, Part>();
  const network = ampSupportNetwork(amp);
  if (network === undefined) {
    return resolved;
  }
  for (const requirement of network.requirements) {
    const candidates = await provider.searchByCategory(requirement.category);
    const match = candidates.find((p) => {
      const q = quantityAttr(p, requirement.attrKey);
      return q !== undefined && sameQuantity(q, requirement.quantity);
    });
    if (match !== undefined) {
      resolved.set(requirement.key, match);
    }
  }
  return resolved;
}

/**
 * Resolve the audio pair honoring the STRUCTURED INTENT (operator Tests A/B) — EXPORTED as the
 * single source shared with the generation-eligibility preflight, so the gate and the recommender
 * can never resolve differently:
 *   - an explicit amplifier refusal is BINDING: no amplifier is resolved, let alone invented;
 *   - a NAMED part resolves by exact identity (shared resolver) or not at all — unresolvable or
 *     wrong-category names yield null (honest absence, never a category substitute);
 *   - unnamed parts fall back to the controlled-category walk (the original behavior).
 */
export async function resolveAudioHardware(
  req: Requirements,
  provider: ComponentSearchProvider,
): Promise<{ amplifier: Part | null; speaker: Part | null; support: Map<SupportKey, Part> }> {
  const intent = req.audio;
  let amplifier: Part | null = null;
  if (intent?.amplifierRefused !== true && intent?.directToController !== true) {
    if (intent?.amplifierPart !== undefined) {
      const exact = await provider.resolveExact(intent.amplifierPart);
      amplifier = exact !== null && partCategoryOf(exact) === 'audio-amplifier' ? exact : null;
    } else {
      amplifier = await firstInCategory(provider, ['audio-amplifier']);
    }
  }
  let speaker: Part | null;
  if (intent?.speakerPart !== undefined) {
    const exact = await provider.resolveExact(intent.speakerPart);
    speaker = exact !== null && partCategoryOf(exact) === 'speaker' ? exact : null;
  } else {
    speaker = await firstInCategory(provider, ['speaker']);
  }
  const support =
    amplifier !== null ? await resolveAudioSupport(amplifier, provider) : new Map<SupportKey, Part>();
  return { amplifier, speaker, support };
}

/**
 * The battery holder for a captured battery source — EXPORTED as the single source shared with the
 * generation-eligibility preflight (the review surface shows the same holder the recommender would
 * place). A NAMED holder (supply.sourceHardware, the operator root-cause fix) resolves by exact
 * identity: unresolvable, wrong-category, or cell-count-contradicting names place NOTHING — honest
 * absence, never a category substitution. Unnamed falls back to the cell-count match against the
 * CAPTURED sourceVolts, never guessed.
 */
export async function resolveHolderPart(
  req: Requirements,
  provider: ComponentSearchProvider,
): Promise<Part | null> {
  if (req.supply.source !== 'battery') {
    return null;
  }
  const cellCount = req.supply.sourceVolts?.cellCount;
  const named = (req.supply.sourceHardware ?? []).find((h) => h.role === 'battery-holder');
  if (named !== undefined) {
    const exact = await provider.resolveExact(named.part);
    if (exact === null) return null;
    if (partCategoryOf(exact) !== 'battery-holder') return null;
    if (cellCount !== undefined && numericAttr(exact, 'cell_count') !== cellCount) return null;
    return exact;
  }
  if (cellCount === undefined) {
    return null;
  }
  const holders = await provider.searchByCategory('battery-holder');
  return holders.find((h) => numericAttr(h, 'cell_count') === cellCount) ?? null;
}

/** Step 1 — the decision: deterministically resolve real parts from the catalog. */
async function select(req: Requirements, provider: ComponentSearchProvider): Promise<Selection> {
  const ref = refAllocator();
  const seen = new Set<string>(); // mpns of functional parts, to avoid double-adding (e.g. temp + humidity -> DHT22)

  let mcu: Selected | null = null;
  const mcuPart: Part | null = await resolveMcuPart(req, provider);
  if (mcuPart) {
    mcu = { ref: ref('U'), kind: 'mcu', part: mcuPart, role: 'microcontroller', pins: MCU_PINS };
    seen.add(mcuPart.mpn);
  }

  // Peripherals are uniformly registry-driven: resolve the part's category, look up its WIRING_REGISTRY
  // template, and let the template declare the main part's pins/role + any support parts (e.g. the LED's
  // series resistor). No per-kind branch here — adding an archetype is a fixture + a template, not code.
  const peripherals: Peripheral[] = [];
  for (const fn of req.functions) {
    const categories = FUNCTION_ALLOWED_CATEGORIES[fn];
    if (!categories) {
      continue; // tag with no category mapping (MCU-intrinsic wifi/ble, or not-yet-in-catalog) — N/A
    }
    const part = await firstInCategory(provider, categories);
    if (!part || seen.has(part.mpn)) {
      continue; // no catalog part in any allowed category, or this part already covers an earlier tag
    }
    const category = partCategoryOf(part);
    const template = category ? WIRING_REGISTRY[category] : undefined;
    if (!category || !template) {
      continue; // resolved part's category has no wiring template — not wireable as a peripheral
    }
    seen.add(part.mpn);

    const main: Selected = {
      ref: ref(template.refPrefix),
      kind: template.kind,
      part,
      role: template.role(fn),
      pins: template.pins,
      quantity: requestedCount(req, fn),
    };
    const support: Selected[] = [];
    for (const spec of template.support ?? []) {
      const supPart = await firstInCategory(provider, [spec.category]);
      if (supPart) {
        support.push({
          ref: ref(spec.refPrefix),
          kind: spec.kind,
          part: supPart,
          role: spec.role,
          pins: spec.pins,
        });
      }
    }
    peripherals.push({ category, main, support });
  }

  // I²C bus pull-ups: a declared I²C bus gets exactly ONE pull-up pair (SDA + SCL) to VCC — shared by ALL
  // devices on the bus, NOT one pair per device or per declared interface (#3). Multiple I²C devices share
  // one physical bus in the hobbyist designs v1 targets, so model a single shared bus regardless of
  // req.io.i2c's magnitude (the old per-io.i2c loop made dangling extra buses). Needs an MCU (bus master /
  // VCC source) and a catalog resistor; with no MCU the missing MCU is surfaced as a coverage line below,
  // never silently swallowed.
  const i2cBuses: I2cBus[] = [];
  if (mcu && req.io.i2c > 0) {
    const resistorPart = await firstInCategory(provider, [RESISTOR_CATEGORY]);
    if (resistorPart) {
      i2cBuses.push({
        index: 1,
        sdaPullup: { ref: ref('R'), kind: 'resistor', part: resistorPart, role: 'I²C bus pull-up', pins: RESISTOR_PINS },
        sclPullup: { ref: ref('R'), kind: 'resistor', part: resistorPart, role: 'I²C bus pull-up', pins: RESISTOR_PINS },
      });
    }
  }

  // ---- Power-source hardware (#68/#85 slice 1) -----------------------------------------------------
  // Resolve every EXACTLY-NAMED via:'part' converter (the shared exact-identity resolver — never a
  // category guess, never a fabricated part) and the matching battery holder (cell_count ===
  // sourceVolts.cellCount), then assess the chain ONCE. Hardware is placed only when the chain is
  // SATISFIED and the pieces genuinely resolved; an unknown or violated chain places nothing (the
  // fail-closed withhold pass in serialize() then withholds every power tie).
  const converters = await resolveConverterClaims(req, provider);
  // The power chain judges part-specific limits, so it takes EXACT identity only — never the
  // family-level placement fallback (operator live review of PR #93).
  const exactMcuPart = await resolveExactMcuPart(req, provider);
  const powerChain = assessPowerChain(req, exactMcuPart ?? undefined, {
    converterFor: (claim) => (claim.part !== undefined ? converters.get(claim.part) : undefined),
  });
  const powerHardware: Selected[] = [];
  if (powerChain.engaged && powerChain.status === 'satisfied') {
    const satisfiedPartClaim = (req.supply.transitions ?? []).find(
      (t) => t.via === 'part' && t.part !== undefined && converters.has(t.part),
    );
    const regulatorPart =
      satisfiedPartClaim?.part !== undefined ? converters.get(satisfiedPartClaim.part) : undefined;
    if (regulatorPart) {
      const holderPart = await resolveHolderPart(req, provider);
      if (holderPart) {
        powerHardware.push({
          ref: ref('BT'),
          kind: 'battery-holder',
          part: holderPart,
          role: 'battery holder',
          pins: () => [
            { id: '+', name: 'positive', role: 'power' },
            { id: '-', name: 'negative', role: 'GND' },
          ],
        });
      }
      powerHardware.push({
        ref: ref('VR'),
        kind: 'voltage-regulator',
        part: regulatorPart,
        role: 'voltage regulator',
        pins: () => [
          { id: 'VIN', name: 'VIN', role: 'power' },
          { id: 'VOUT', name: 'VOUT', role: 'power' },
          { id: 'GND', name: 'GND', role: 'GND' },
        ],
      });
    }
  }

  // ---- Audio-output hardware (#68/#85 slice 2) -----------------------------------------------------
  // Resolve the amplifier + speaker candidates through the controlled categories, then assess the
  // whole controller→amplifier→speaker chain ONCE (checks/audio-chain.ts). Hardware is placed only
  // when the chain is SATISFIED — an unknown or violated chain places nothing (no unsafe connection
  // exists to withhold; the omission surface + the audioChain disclosure carry the honesty). The
  // chain rides the PROVEN rail: an engaged-but-unsatisfied power chain keeps audio unknown.
  const audioParts: Selection['audioParts'] = { amplifier: null, speaker: null };
  let audioChain: AudioChainAssessment = { engaged: false, status: 'satisfied', unresolved: [], blockers: [] };
  const audioHardware: Selected[] = [];
  const audioSupport: Selection['audioSupport'] = [];
  if (audioChainEngaged(req)) {
    // Intent-honoring resolution (the shared exported resolver — the eligibility gate uses the SAME
    // one): refusals binding, named parts exact-or-nothing, unnamed via the controlled categories.
    const resolved = await resolveAudioHardware(req, provider);
    audioParts.amplifier = resolved.amplifier;
    audioParts.speaker = resolved.speaker;
    const support = resolved.support;
    audioChain = assessAudioChain(req, {
      // EXACT identity here too (the agreement invariant): the controller's modeled tone-output
      // capability is part-specific evidence, and the eligibility gate already assesses audio with
      // the exact board — passing the family fallback here would let placement claim a capability
      // the gate never granted.
      mcuPart: exactMcuPart ?? undefined,
      amplifier: audioParts.amplifier ?? undefined,
      speaker: audioParts.speaker ?? undefined,
      railProven: !powerChain.engaged || powerChain.status === 'satisfied',
      support,
    });
    if (audioChain.status === 'satisfied' && audioParts.amplifier && audioParts.speaker) {
      const ap = ampAudioPath(audioParts.amplifier);
      const sd = speakerAudioData(audioParts.speaker);
      const network = ampSupportNetwork(audioParts.amplifier);
      if (ap && sd && network) {
        // Pins come from the MODELED paths (catalog data), never a hardcoded pin table. The
        // control pins (SE/BTL, SHUTDOWN) and BYPASS are part of the modeled network.
        audioHardware.push({
          ref: ref('U'),
          kind: 'audio-amplifier',
          part: audioParts.amplifier,
          role: 'audio amplifier',
          pins: () => [
            { id: ap.powerPath, name: ap.powerPath, role: 'power' },
            { id: ap.groundPath, name: ap.groundPath, role: 'GND' },
            { id: ap.inputPath, name: ap.inputPath, role: 'signal' },
            { id: ap.outputPosPath, name: ap.outputPosPath, role: 'signal' },
            { id: ap.outputNegPath, name: ap.outputNegPath, role: 'signal' },
            { id: network.bypassPath, name: network.bypassPath, role: 'signal' },
            { id: network.modePath, name: network.modePath, role: 'signal' },
            { id: network.shutdownPath, name: network.shutdownPath, role: 'signal' },
          ],
        });
        audioHardware.push({
          ref: ref('LS'), // LS = loudspeaker refdes (EE convention)
          kind: 'speaker',
          part: audioParts.speaker,
          role: 'speaker',
          pins: () => [
            { id: sd.terminalPosPath, name: 'positive terminal', role: 'signal' },
            { id: sd.terminalNegPath, name: 'negative terminal', role: 'passive' },
          ],
        });
        // Every resolved support component places with its datasheet role/value label. A resolved
        // RECOMMENDED component (the bulk capacitor) places too; an unresolved one simply does not
        // (only required ones gate the verdict, in the assessor).
        for (const requirement of network.requirements) {
          const part = support.get(requirement.key);
          if (part === undefined) continue;
          audioSupport.push({
            key: requirement.key,
            sel: {
              ref: ref(requirement.category === 'resistor' ? 'R' : 'C'),
              kind: requirement.category,
              part,
              role: requirement.label,
              pins: RESISTOR_PINS, // two-terminal passive: pins '1'/'2', role 'passive'
            },
          });
        }
      }
    }
  }

  const { coverage, unaccountedIo } = detectCoverage(req, mcuPart, peripherals, {
    placed: audioHardware.length > 0,
    ampPart: audioParts.amplifier,
    speakerPart: audioParts.speaker,
    chain: audioChain,
  });
  return {
    mcu,
    peripherals,
    i2cBuses,
    coverage,
    unaccountedIo,
    powerHardware,
    powerChain,
    audioHardware,
    audioChain,
    audioParts,
    audioSupport,
  };
}

/**
 * The surfacing walk (#1 coverage + the #42 Part 2a io audit), CENTRALIZED (M7 Layer 1, #52/#53): what
 * was requested but could NOT be represented — surfaced so the design NEVER silently omits. Pure over its
 * inputs and SELECTION-INDEPENDENT: it consumes whatever selection produced (possibly nothing), so the
 * same requirements yield byte-equal surfacing whether or not an MCU or any part was found (the
 * cross-path lock in tests/recommend-coverage-mcu-part). #50's future cross-tag attribution machinery
 * lands HERE — centralized, not pre-built. This does NOT detect wrong-category substitution of a
 * representable-but-wrong upstream tag — that class needs vocabulary (#25).
 */
function detectCoverage(
  req: Requirements,
  mcuPart: Part | null,
  peripherals: Peripheral[],
  audio: {
    placed: boolean;
    ampPart: Part | null;
    speakerPart: Part | null;
    chain: AudioChainAssessment;
  },
): { coverage: UnmetRequest[]; unaccountedIo: UnaccountedIo[] } {
  const coverage: UnmetRequest[] = [];
  // A requested MCU family with no catalog part ('none' is a requested absence, never an omission).
  if (req.mcu.family !== 'none' && !mcuPart) {
    coverage.push({
      request: `microcontroller family ${req.mcu.family}`,
      reason: 'no matching part in the catalog',
    });
  }
  // #52 (H1/H2): a NAMED part request is its own obligation. Unresolvable + family 'none' was fully
  // silent (the omission); unresolvable + a resolvable family silently substituted the family-level part
  // (the substitution class, #25). Either way the named part is surfaced — omitted or substituted, never
  // silent. Identity is the SHARED exact matcher, not raw string equality: an exact-identity hit
  // ("Espressif ESP32-WROOM-32" → ESP32-WROOM-32) is the requested part, so this line cannot false-fire.
  if (req.mcu.part !== undefined && (mcuPart === null || !isExactPartMatch(req.mcu.part, mcuPart))) {
    coverage.push({
      request: `microcontroller part ${req.mcu.part}`,
      reason:
        mcuPart === null
          ? 'no matching part in the catalog'
          : `no exact match in the catalog; a family-level ${req.mcu.family} part was selected instead`,
    });
  }
  const coveredCategories = new Set(peripherals.map((p) => p.category));
  // Mapped-but-uncovered tags feed the io-audit's FOLD below (their coverage line already explains the io
  // they would consume). Unmapped tags are NOT collected — with no allowed categories there is no
  // composition path to fold through (the documented doubled residual, e.g. motor-servo + pwmOut).
  const unfulfilledMappedTags: FunctionTag[] = [];
  for (const fn of req.functions) {
    // #35: a tag the SELECTED MCU family itself provides (wifi/ble on an esp32) is NOT an omission —
    // nothing is missing, so no coverage line (and job-fitness reads it satisfied via the same
    // family-aware table: the two surfaces agree). A family outside providedBy falls through below.
    if (mcuIntrinsicReason(fn, req.mcu.family) !== undefined) {
      continue;
    }
    // Audio tags are AUDIO-SUBSYSTEM-owned (#68/#85 slice 2): placement happens only when the whole
    // controller→amplifier→speaker chain proved satisfied, so coverage must not read them through
    // the generic category walk. Placed = covered. Not placed: a genuinely partless category keeps
    // the legacy empty-category wording; a resolvable part that the chain kept out gets the honest
    // chain-based reason (the parts exist — saying "no part available" would be false).
    if (fn === 'speaker' || fn === 'audio-amplifier') {
      if (audio.placed) {
        continue;
      }
      const candidate = fn === 'speaker' ? audio.speakerPart : audio.ampPart;
      coverage.push({
        request: `${fn} (function)`,
        reason:
          candidate === null
            ? 'no part available in its category'
            : audio.chain.status === 'violated'
              ? 'the catalog evidence shows this audio arrangement cannot work — the part was not placed (see the audio output disclosure)'
              : 'the audio output path could not be verified against the catalog — the part was not placed (see the audio output disclosure)',
      });
      unfulfilledMappedTags.push(fn);
      continue;
    }
    const allowed = FUNCTION_ALLOWED_CATEGORIES[fn];
    if (!allowed) {
      coverage.push({ request: `${fn} (function)`, reason: 'no matching part category in the catalog' });
    } else if (!allowed.some((c) => coveredCategories.has(c))) {
      coverage.push({ request: `${fn} (function)`, reason: 'no part available in its category' });
      unfulfilledMappedTags.push(fn);
    }
  }

  // The io-consumption audit (#42 Part 2a): declared io counts nothing selected accounts for — the
  // backstop for requirements that arrive ONLY as counts (invisible to the tag walks above). Consumers
  // are the peripheral mains with their ×N quantity — the BOM-walk equivalent (BOM lines are flatten(sel)
  // aggregated, and every consumption-bearing line IS a peripheral main); the MCU and support parts are
  // absent from CATEGORY_IO_CONSUMPTION by design, so they can never account for io.
  const consumers: { category: PartCategory; quantity: number }[] = [
    ...peripherals.map((p) => ({ category: p.category, quantity: p.main.quantity ?? 1 })),
    // Placed audio hardware consumes like any peripheral: the amplifier is the MCU-facing consumer
    // (CATEGORY_IO_CONSUMPTION: pwmOut 1); the speaker is explicit-empty (hangs off the amp).
    ...(audio.placed
      ? [
          { category: 'audio-amplifier' as PartCategory, quantity: 1 },
          { category: 'speaker' as PartCategory, quantity: 1 },
        ]
      : []),
  ];
  const unaccountedIo = auditUnaccountedIo(req.io, consumers, unfulfilledMappedTags);

  // #50 — the attribution-remainder check (the GUARANTEE; the extraction guidance is the ergonomics).
  // The zero-vs-nonzero audit above cannot see a SHORTFALL: with quantity io-driven, one tag absorbs a
  // shared field's whole count (2 door sensors + 1 button -> 3 silent pushbuttons). Once functionCounts
  // caps quantities, declared counts can exceed what the selected parts attribute — that remainder is
  // surfaced here, per field: "N declared; M attributed — R unattributed". Selection-independent like
  // everything in this walk (expected is computed from the same peripherals on every path). Fold and
  // exemption discipline unchanged: a folded field is already explained by its tag's coverage line, and
  // the audit's own entries (accounted 0) already cover the no-consumer case — the remainder fires only
  // when something consumed PART of the field. #24 posture: counts are declared, the line only SURFACES.
  const folded = new Set<keyof IoCounts>();
  for (const tag of unfulfilledMappedTags) {
    for (const category of FUNCTION_ALLOWED_CATEGORIES[tag] ?? []) {
      for (const [field, perUnit] of Object.entries(CATEGORY_IO_CONSUMPTION[category] ?? {})) {
        if ((perUnit ?? 0) > 0) {
          folded.add(field as keyof IoCounts);
        }
      }
    }
  }
  for (const field of AUDITED_IO_FIELDS) {
    const declared = req.io[field];
    if (declared === 0 || folded.has(field)) {
      continue;
    }
    let attributed = 0;
    for (const c of consumers) {
      attributed += (CATEGORY_IO_CONSUMPTION[c.category]?.[field] ?? 0) * c.quantity;
    }
    const remainder = declared - attributed;
    if (attributed > 0 && remainder > 0) {
      unaccountedIo.push({
        field,
        declared,
        request: `${remainder} of ${declared} declared ${field} connections`,
        reason: `${declared} declared; ${attributed} attributed — ${remainder} unattributed (parts discussed but not representable may account for the rest; see the design notes)`,
      });
    }
  }

  return { coverage, unaccountedIo };
}

function flatten(sel: Selection): Selected[] {
  const out: Selected[] = [];
  if (sel.mcu) {
    out.push(sel.mcu);
  }
  out.push(...sel.powerHardware);
  for (const p of sel.peripherals) {
    out.push(p.main, ...p.support);
  }
  out.push(...sel.audioHardware);
  out.push(...sel.audioSupport.map((s) => s.sel));
  for (const bus of sel.i2cBuses) {
    out.push(bus.sdaPullup, bus.sclPullup);
  }
  return out;
}

/** Step 2 — reason in prose (ADR-0010). Deterministic in M1; an LlmClient.complete() call in M3. */
function reason(req: Requirements, sel: Selection): string {
  const lines = [`Suggested design for a ${req.projectType} project on a ${req.supply.railVolts}V rail.`];
  for (const s of flatten(sel)) {
    lines.push(`- ${s.ref} (${s.role}): ${s.part.mpn} — ${s.part.description}`);
  }
  if (flatten(sel).length === 0) {
    lines.push('- No catalog parts matched the stated requirements.');
  }
  if (sel.i2cBuses.length > 0) {
    lines.push(
      `I²C: ${sel.i2cBuses.length} bus(es), each with SDA and SCL pull-up resistors to VCC so the bus ` +
        "doesn't float.",
    );
  }
  lines.push(
    'Wiring: peripherals share the VCC and GND rails; each peripheral signal line goes to an MCU ' +
      'GPIO; LEDs are driven through a series current-limiting resistor. This is an unverified suggestion.',
  );
  return lines.join('\n');
}

function toComponent(s: Selected): NetlistComponent {
  // Pins come from the wiring registry (carried on the Selected as a fresh-list factory), so component
  // shape is uniformly registry-defined — no per-kind PINS table here.
  return { ref: s.ref, kind: s.kind, mpn: s.part.mpn, provider: s.part.provider, pins: s.pins() };
}

/** Step 3 — serialize the decision into the typed BOM + Netlist schemas. */
function serialize(
  req: Requirements,
  sel: Selection,
): Omit<RecommendationResult, 'claims' | 'coverage' | 'unaccountedIo'> {
  const all = flatten(sel);

  // BOM: aggregate quantity by (mpn, provider); a resistor shared across LEDs sums up.
  const bomByKey = new Map<string, BomLine>();
  for (const s of all) {
    // \u0000 delimiter: a deliberate NUL-byte key separator. Edit ONLY via a tool-generated escape (see NOTES/consulting-log.md) -- typing \u0000 directly is converted to a raw NUL by the harness and silently re-binaries this file.
    const key = `${s.part.mpn}\u0000${s.part.provider}`;
    // Aggregate by (mpn, provider, ROLE) — not just (mpn, provider). The same MPN serving two roles (an
    // LED series resistor and an I²C pull-up of the same part, say) must stay distinct, accurately-labelled
    // BOM lines instead of collapsing into one whose role is whichever was seen first. Extend the key with
    // the role behind a runtime NUL (String.fromCharCode(0) yields the separator at runtime, so the source
    // carries no NUL escape — same "can't appear in the data" guarantee as the mpn/provider key above).
    const lineKey = `${key}${String.fromCharCode(0)}${s.role}`;
    const qty = s.quantity ?? 1; // honest aggregate (#2): one BOM line shows ×N; the netlist wires one
    const existing = bomByKey.get(lineKey);
    if (existing) {
      existing.quantity += qty;
    } else {
      bomByKey.set(lineKey, { mpn: s.part.mpn, provider: s.part.provider, quantity: qty, role: s.role });
    }
  }
  const bom: BillOfMaterials = { lines: [...bomByKey.values()] };

  // Netlist: one component per selected part, then power/GND rails + per-peripheral signal nets.
  const components: NetlistComponent[] = all.map(toComponent);
  const componentByRef = new Map(components.map((c) => [c.ref, c]));
  const nets: Net[] = [];

  const vcc: NetConnection[] = [];
  const gnd: NetConnection[] = [];
  if (sel.mcu) {
    vcc.push({ component: sel.mcu.ref, pin: 'VCC' });
    gnd.push({ component: sel.mcu.ref, pin: 'GND' });
  }

  let gpioN = 0;
  const allocGpio = (): string | null => {
    if (!sel.mcu) {
      return null;
    }
    gpioN += 1;
    const id = `GPIO${gpioN}`;
    componentByRef.get(sel.mcu.ref)?.pins.push({ id, name: id, role: 'GPIO' });
    return id;
  };

  // Peripheral wiring is uniformly registry-driven: each peripheral's template wires its main +
  // support components into the netlist through the shared WireContext (rails + GPIO allocator + nets).
  // I²C peripherals (the OLED) register their bus pins via ctx.joinI2c; the I²C pass below ties them onto
  // the bus net alongside the pull-ups (this list is empty for designs with no I²C device, keeping their
  // bus nets byte-identical).
  const i2cDevices: { ref: string; sdaPin: string; sclPin: string }[] = [];
  const ctx: WireContext = {
    mcuRef: sel.mcu?.ref ?? null,
    allocGpio,
    vcc,
    gnd,
    nets,
    joinI2c: (deviceRef, sdaPin, sclPin) => {
      i2cDevices.push({ ref: deviceRef, sdaPin, sclPin });
    },
  };
  for (const p of sel.peripherals) {
    const template = WIRING_REGISTRY[p.category];
    if (!template) {
      continue; // defensive: select() only admits peripherals whose category has a template
    }
    const mainComp = componentByRef.get(p.main.ref);
    if (!mainComp) {
      continue;
    }
    const supportComps = p.support
      .map((s) => componentByRef.get(s.ref))
      .filter((c): c is NetlistComponent => c !== undefined);
    template.wire(mainComp, supportComps, ctx);
  }

  // Audio-output wiring (#68/#85 slice 2 + the consultant correction): the full datasheet BTL
  // application topology — controller tone → CI → RI → amplifier input (with RF feedback closing
  // on VO+), amplifier outputs → speaker terminals, CB on BYPASS, CS (+ the recommended bulk) on
  // the rails, and the deterministic SE/BTL + SHUTDOWN straps to ground. Present ONLY when the
  // audio chain proved satisfied (placement in select()) — the speaker touches ONLY the amplifier
  // side, never an MCU pin and never a rail, and the controller NEVER wires straight into the
  // amplifier input (the input-conditioning network is between them by construction).
  const ampSel = sel.audioHardware.find((a) => a.kind === 'audio-amplifier');
  const spkSel = sel.audioHardware.find((a) => a.kind === 'speaker');
  if (ampSel && spkSel) {
    const ap = ampAudioPath(ampSel.part);
    const sd = speakerAudioData(spkSel.part);
    const network = ampSupportNetwork(ampSel.part);
    const supportRef = (key: SupportKey): string | undefined =>
      sel.audioSupport.find((s) => s.key === key)?.sel.ref;
    const ci = supportRef('input-coupling-capacitor');
    const ri = supportRef('input-resistor');
    const rf = supportRef('feedback-resistor');
    const cb = supportRef('bypass-capacitor');
    const cs = supportRef('supply-decoupling-capacitor');
    const cbulk = supportRef('bulk-decoupling-capacitor');
    // Placement guaranteed the required network resolved (satisfied chain) — the guard is defensive.
    if (ap && sd && network && ci && ri && rf && cb && cs) {
      vcc.push({ component: ampSel.ref, pin: ap.powerPath });
      gnd.push({ component: ampSel.ref, pin: ap.groundPath });
      // controller tone → CI → RI → IN; RF closes the feedback from IN to VO+ (datasheet Figure 51
      // topology; gain and effective input impedance set by the modeled RI/RF values).
      const gpio = allocGpio();
      if (gpio && sel.mcu) {
        nets.push({
          name: `${ampSel.ref}_TONE`,
          connections: [
            { component: sel.mcu.ref, pin: gpio },
            { component: ci, pin: '1' },
          ],
        });
      }
      nets.push({
        name: `${ampSel.ref}_CI_RI`,
        connections: [
          { component: ci, pin: '2' },
          { component: ri, pin: '1' },
        ],
      });
      nets.push({
        name: `${ampSel.ref}_${ap.inputPath}`,
        connections: [
          { component: ri, pin: '2' },
          { component: ampSel.ref, pin: ap.inputPath },
          { component: rf, pin: '1' },
        ],
      });
      nets.push({
        name: `${spkSel.ref}_POS`,
        connections: [
          { component: ampSel.ref, pin: ap.outputPosPath },
          { component: rf, pin: '2' },
          { component: spkSel.ref, pin: sd.terminalPosPath },
        ],
      });
      nets.push({
        name: `${spkSel.ref}_NEG`,
        connections: [
          { component: ampSel.ref, pin: ap.outputNegPath },
          { component: spkSel.ref, pin: sd.terminalNegPath },
        ],
      });
      // midrail bypass: CB from the BYPASS pin to ground.
      nets.push({
        name: `${ampSel.ref}_${network.bypassPath}`,
        connections: [
          { component: ampSel.ref, pin: network.bypassPath },
          { component: cb, pin: '1' },
        ],
      });
      gnd.push({ component: cb, pin: '2' });
      // supply decoupling: CS (and the recommended bulk capacitor when placed) across VDD/GND.
      vcc.push({ component: cs, pin: '1' });
      gnd.push({ component: cs, pin: '2' });
      if (cbulk) {
        vcc.push({ component: cbulk, pin: '1' });
        gnd.push({ component: cbulk, pin: '2' });
      }
      // deterministic control states: both straps to ground (modeled states, e.g. low = BTL mode,
      // low = amplifier enabled) — never left floating, never an undocumented level.
      gnd.push({ component: ampSel.ref, pin: network.modePath });
      gnd.push({ component: ampSel.ref, pin: network.shutdownPath });
    }
  }

  for (const bus of sel.i2cBuses) {
    if (!sel.mcu) {
      continue;
    }
    const mcuComp = componentByRef.get(sel.mcu.ref);
    const sdaPin = `SDA${bus.index}`;
    const sclPin = `SCL${bus.index}`;
    mcuComp?.pins.push({ id: sdaPin, name: sdaPin, role: 'signal' });
    mcuComp?.pins.push({ id: sclPin, name: sclPin, role: 'signal' });
    // Each pull-up: top to the VCC rail, bottom to its bus line. The VCC rail thus carries both a
    // power pin and the pull-up resistors, which is what pullup-present looks for.
    vcc.push({ component: bus.sdaPullup.ref, pin: '1' });
    vcc.push({ component: bus.sclPullup.ref, pin: '1' });
    // I²C peripherals (e.g. the OLED) join the single shared bus, wired between the MCU master and the
    // pull-up on the SAME net — so SDA/SCL is one shared bus, not a per-device stub. The list is empty for
    // an I²C design with no peripheral device (e.g. gi-i2c-golden), keeping its bus nets byte-identical.
    const devices = i2cDevices;
    nets.push({
      name: `I2C${bus.index}_SDA`,
      connections: [
        { component: sel.mcu.ref, pin: sdaPin },
        ...devices.map((d) => ({ component: d.ref, pin: d.sdaPin })),
        { component: bus.sdaPullup.ref, pin: '2' },
      ],
    });
    nets.push({
      name: `I2C${bus.index}_SCL`,
      connections: [
        { component: sel.mcu.ref, pin: sclPin },
        ...devices.map((d) => ({ component: d.ref, pin: d.sclPin })),
        { component: bus.sclPullup.ref, pin: '2' },
      ],
    });
  }

  // Fail-closed power safety (#22): a peripheral MAIN whose declared voltage domain is incompatible with
  // the rail(s) — or whose voltage is unknown — must NOT tie its power pin directly to the rail. Remove the
  // tie the template added and record a structured withheld connection; the pin then floats by design and
  // netlist-graph is told to skip it (validate.ts passes these on). The DECISION is single-sourced in
  // assessPowerCompat — net emission and the supply-rail check share it (binding condition 8). satisfied
  // emits; violated and unknown withhold (unknown is not permission to guess — binding condition 2).
  const rails = candidateRails(req.supply);
  const railLabel = rails.length > 0 ? `${rails.join('/')}V rail (declared)` : 'declared rail';
  const withheldPower: WithheldPowerConnection[] = [];
  for (const p of sel.peripherals) {
    const at = vcc.findIndex((c) => c.component === p.main.ref && c.pin === 'VCC');
    if (at === -1) continue; // this peripheral wired no direct power pin (e.g. a passive switch)
    const a = assessPowerCompat(numericAttr(p.main.part, 'supply_voltage'), rails);
    if (a.status === 'satisfied') continue; // compatible — emit the tie as the template wired it
    vcc.splice(at, 1); // fail closed: do NOT emit the incompatible direct power connection
    withheldPower.push({
      source: railLabel,
      sourceVoltage: rails,
      destComponent: p.main.ref,
      destPin: 'VCC',
      destAcceptedVoltage: a.partVoltage,
      status: a.status === 'violated' ? 'violated' : 'unknown',
      reason:
        a.status === 'violated'
          ? `${p.main.part.mpn} accepts ${a.partVoltage}V but the rail is ${rails.join('/')}V — a compatible rail or a conversion path is required`
          : `voltage compatibility could not be determined because the required voltage data is unavailable (no supply voltage on record for ${p.main.part.mpn})`,
      resolutionKind: a.status === 'violated' ? 'compatible-rail-required' : 'voltage-data-required',
    });
  }

  // Power-CHAIN feasibility (the Pico/four-AA live finding) — one level up from the per-part pass
  // above: is the RAIL ITSELF proven to exist? The DECISION is single-sourced in
  // checks/power-chain.ts (assessPowerChain) — a described conversion is a claim, a declared rail is
  // not evidence, a nominal voltage never satisfies. Engaged only by the new sourceVolts/transitions
  // data (legacy shapes byte-identical). When the chain is violated or unknown, EVERY remaining
  // direct power tie is withheld — no part may be tied to a rail whose existence is unproven — and
  // the verdict rides out on the result for the Blocked presentation. No board, battery, or part is
  // special-cased here: everything flows from schema + catalog capability data + the shared assessor.
  const chain = sel.powerChain;
  if (chain.engaged && chain.status !== 'satisfied') {
    const chainStatus: 'violated' | 'unknown' = chain.status === 'violated' ? 'violated' : 'unknown';
    const chainReason =
      chain.unresolved.length > 0
        ? `the power chain is ${chainStatus === 'violated' ? 'violated' : 'unproven'}: ${chain.unresolved.join('; ')}`
        : `the source-to-rail power chain is ${chainStatus === 'violated' ? 'violated' : 'unproven'}`;
    // EVERY tie to the unproven rail is withheld — powered parts AND passive pull-up tops alike: the
    // rail's existence is the thing in question, so nothing may be connected to it. (On an I²C design
    // this can also fail pullup-present — honest: the pull-ups genuinely are not tied to VCC — but the
    // design is already Blocked by the chain verdict, which is the leading surface.)
    for (const tie of [...vcc]) {
      const at = vcc.findIndex((c) => c.component === tie.component && c.pin === tie.pin);
      vcc.splice(at, 1);
      withheldPower.push({
        source: railLabel,
        sourceVoltage: rails,
        destComponent: tie.component,
        destPin: tie.pin,
        status: chainStatus,
        reason: chainReason,
        resolutionKind: chainStatus === 'violated' ? 'compatible-rail-required' : 'voltage-data-required',
      });
    }
  }

  // Power-source hardware wiring (#68 slice 1): cells/holder -> regulator VIN (the VBAT net),
  // regulator VOUT -> the VCC rail, shared ground. Present ONLY when the chain proved satisfied and
  // the parts resolved (placement in select()) — a bare declared rail never fabricates any of this.
  const holderSel = sel.powerHardware.find((h) => h.kind === 'battery-holder');
  const regulatorSel = sel.powerHardware.find((h) => h.kind === 'voltage-regulator');
  if (regulatorSel) {
    const vbat: NetConnection[] = [];
    if (holderSel) {
      vbat.push({ component: holderSel.ref, pin: '+' });
      gnd.push({ component: holderSel.ref, pin: '-' });
    }
    vbat.push({ component: regulatorSel.ref, pin: 'VIN' });
    nets.unshift({ name: 'VBAT', connections: vbat });
    vcc.push({ component: regulatorSel.ref, pin: 'VOUT' });
    gnd.push({ component: regulatorSel.ref, pin: 'GND' });
  }

  if (vcc.length > 0) {
    nets.unshift({ name: 'VCC', connections: vcc });
  }
  if (gnd.length > 0) {
    nets.push({ name: 'GND', connections: gnd });
  }

  // The verdict rides out ONLY when engaged — a legacy artifact carries no powerChain key at all.
  const powerChain = chain.engaged ? { status: chain.status, unresolved: chain.unresolved } : undefined;
  // Same discipline for the audio chain (#68/#85 slice 2): only audio-engaged shapes carry the key.
  const audioChain = sel.audioChain.engaged
    ? {
        status: sel.audioChain.status,
        unresolved: sel.audioChain.unresolved,
        ...(sel.audioChain.resolved !== undefined ? { resolved: sel.audioChain.resolved } : {}),
      }
    : undefined;
  return { bom, netlist: { components, nets }, withheldPower, powerChain, audioChain };
}

export class TrivialRecommender implements Recommender {
  async recommend(req: Requirements, provider: ComponentSearchProvider): Promise<RecommendationResult> {
    const { bom, netlist, claims, coverage, unaccountedIo, withheldPower, powerChain, audioChain } =
      await this.plan(req, provider);
    let base: RecommendationResult = { bom, netlist, claims, coverage, unaccountedIo };
    // Power-chain feasibility: the verdict rides out ONLY when the Requirements engaged the chain
    // assessment — a legacy artifact carries no powerChain key and serializes byte-identically.
    if (powerChain !== undefined) {
      base = { ...base, powerChain };
    }
    // Audio-chain feasibility (#68/#85 slice 2): same engagement discipline as powerChain.
    if (audioChain !== undefined) {
      base = { ...base, audioChain };
    }
    // #22: OMIT withheldPower when empty so an artifact with no withheld tie serializes byte-identically
    // to the pre-#22 output (minimizes serialized-artifact drift).
    if (withheldPower && withheldPower.length > 0) {
      base = { ...base, withheldPower };
    }
    // #56: the notes passthrough — verbatim, no interpretation. Notes are the extraction's designated
    // honest record for unrepresentable parts; copying them onto the result lets every renderer (text
    // and React alike) show them. Absent/empty notes add no field (renders stay byte-identical).
    return req.notes ? { ...base, designNotes: req.notes } : base;
  }

  /** Prose-then-serialize (ADR-0010): decide -> reason in prose -> serialize -> validate (ADR-0014). */
  async plan(req: Requirements, provider: ComponentSearchProvider): Promise<RecommendationPlan> {
    const sel = await select(req, provider);
    const rationale = reason(req, sel);
    const { bom, netlist, withheldPower, powerChain, audioChain } = serialize(req, sel);
    // #22: the withheld pins let netlist-graph skip an intentionally-unpowered pin (validate.ts).
    const withheldPins = (withheldPower ?? []).map((w) => ({ component: w.destComponent, pin: w.destPin }));
    const claims = await validateArtifact(req, bom, netlist, provider, withheldPins);
    return {
      bom,
      netlist,
      claims,
      coverage: sel.coverage,
      unaccountedIo: sel.unaccountedIo,
      rationale,
      withheldPower,
      powerChain,
      audioChain,
    };
  }
}
