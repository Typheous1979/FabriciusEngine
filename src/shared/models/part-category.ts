// Controlled vocabularies for the job-fitness rule (M2 oracle redesign). The rule is an EXACT enum
// lookup, never fuzzy/similarity. Two hand-authored tables:
//   - CATEGORY_TO_ENUM: a Part's free-text catalog category -> a controlled PartCategory. Exact string
//     match. A BUILD-TIME INVARIANT (tests/evals-part-category) requires every fixture category to have
//     an entry, so an unmapped category is a build failure (extend the table), NEVER a runtime
//     "violated" (which would be a false defect). That invariant is what makes job-fitness
//     always-decidable.
//   - FUNCTION_ALLOWED_CATEGORIES: each Requirements function tag -> the PartCategories that provide it
//     (many-to-many). Since #35, a tag with no entry is a job-fitness VIOLATION (the parts list cannot
//     fulfill it — the oracle agrees with the coverage surface), EXCEPT the MCU-intrinsic tags in
//     MCU_INTRINSIC_TAGS below (family-aware: satisfied by the selected MCU itself, never violated).
// No Part-schema change: this is a normalization layer over the existing free-text `category`.

import type { Part } from './part';
import type { FunctionTag, McuFamily } from './requirements';

export const PART_CATEGORIES = [
  'mcu',
  'temp-humidity-sensor',
  'temperature-sensor',
  'humidity-sensor',
  'led',
  'resistor',
  'oled-display',
  'lcd-display',
  'rtc-module',
  'addressable-led-strip',
  'relay',
  'pushbutton',
  // #42 Part 1: deliberately FIXTURELESS part-class categories (the strip pattern) — see the
  // FUNCTION_ALLOWED_CATEGORIES entries below for why. (rotary-encoder gained its fixture in
  // Increment C and moved to the served block below.)
  'potentiometer',
  'speaker',
  'audio-amplifier',
  // Increment C (#25 evidence): categories SERVED by fixtures — formerly starving tags.
  'rotary-encoder',
  'buzzer',
  'distance-sensor',
  'sd-card-module',
  // Increment D (#46, operator-signed): the formerly tag-less classes, served.
  'gps-module',
  'reed-switch',
  // Power-source hardware (#68/#85 slice 1): NOT function-tag-driven — these parts arrive through the
  // captured supply state (source + sourceVolts + a verified transition claim), never through
  // FUNCTION_TAGS, so no extraction-vocabulary or arbitraries-mirror change rides this addition.
  'battery-holder',
  'voltage-regulator',
  // Audio application network (#68/#85 slice 2, consultant correction): support-part category like
  // 'resistor' — never function-tag-driven, resolved only through an amplifier's modeled network.
  'capacitor',
] as const;
export type PartCategory = (typeof PART_CATEGORIES)[number];

// Exact-match: free-text catalog category string -> controlled PartCategory. Every distinct fixture
// category MUST appear here (enforced by the build-time invariant test).
export const CATEGORY_TO_ENUM: Record<string, PartCategory> = {
  'RF Microcontrollers': 'mcu',
  'Temperature & Humidity Sensors': 'temp-humidity-sensor',
  'Temperature Sensors': 'temperature-sensor',
  'Through Hole Resistors': 'resistor',
  'LED Indication': 'led',
  'Relay Modules': 'relay',
  'Tactile Switches': 'pushbutton',
  'OLED Displays': 'oled-display',
  'Character LCD Displays': 'lcd-display',
  'RTC Modules': 'rtc-module',
  Microcontrollers: 'mcu', // non-RF MCU boards (Arduino Uno/ATmega328, RP2040/Pico); ESP32 stays 'RF Microcontrollers' (#30)
  // Increment C (#25 evidence): the served formerly-starving categories.
  'Rotary Encoders': 'rotary-encoder',
  Buzzers: 'buzzer',
  'Distance Sensors': 'distance-sensor',
  'SD Card Modules': 'sd-card-module',
  // Increment D (#46): the formerly tag-less classes.
  'GPS Modules': 'gps-module',
  'Reed Switches': 'reed-switch',
  // Power-source hardware (#68/#85 slice 1).
  'Battery Holders': 'battery-holder',
  'DC DC Converters': 'voltage-regulator',
  // Audio-output hardware (#68/#85 slice 2): the formerly-fixtureless #42 Part 1 categories, served.
  'Audio Amplifiers': 'audio-amplifier',
  Speakers: 'speaker',
  // The TPA711 application network's capacitor fixtures (consultant correction).
  'Ceramic Capacitors': 'capacitor',
  'Tantalum Capacitors': 'capacitor',
  'Aluminum Electrolytic Capacitors': 'capacitor',
};

// Many-to-many: function tag -> the categories that satisfy it. Omitted tags: MCU-intrinsic ones live in
// MCU_INTRINSIC_TAGS below (satisfied by the MCU, family-aware); everything else unmapped is a job-fitness
// VIOLATION since #35 (not-yet-in-catalog: soil-moisture, motion-pir, light, motor-* — add entries here
// when their fixtures + categories land; motor-dc/motor-servo are DEFERRED to the #68 power/driver
// session by the Increment C ratified split).
// ARRAY ORDER = SELECTION PREFERENCE: catalog-driven selection (firstInCategory) tries a tag's categories
// in order and takes the first catalog hit, so list the preferred category first (ADR-0014; JOURNAL 2026-06-22).
export const FUNCTION_ALLOWED_CATEGORIES: Partial<Record<FunctionTag, PartCategory[]>> = {
  temperature: ['temperature-sensor', 'temp-humidity-sensor'],
  humidity: ['humidity-sensor', 'temp-humidity-sensor'],
  'display-led': ['led'],
  'display-oled': ['oled-display'],
  'display-lcd': ['lcd-display'],
  rtc: ['rtc-module'],
  // Mapped but DELIBERATELY part-less until the multi-rail power model lands (#22): a 5 V, amps-scale
  // strip must not be wired onto the flattened single-VCC model. An in-vocabulary tag with an empty
  // category resolves as an HONEST coverage omission ("no part available in its category", #17 layer) —
  // never a wired indicator-LED substitute (#21).
  'addressable-led-strip': ['addressable-led-strip'],
  relay: ['relay'],
  button: ['pushbutton'],
  // #42 Part 1: part-classes live testing showed degrade SILENTLY without a tag (pots captured only as
  // io.analogIn and vanished — io-only requirements bypass both omission walks; encoder -> button,
  // speaker -> buzzer, PAM8302 amp -> nothing). potentiometer stays deliberately FIXTURELESS like the
  // strip above: a request resolves to the honest "no part available in its category" coverage line
  // PLUS a job-fitness violation (dual surfacing) — never a substitute, never only a number (pots need
  // pin modeling the netlist lacks).
  potentiometer: ['potentiometer'],
  // Audio-output hardware (#68/#85 slice 2): speaker + audio-amplifier are now SERVED by exact
  // fixtures (TPA711 / CDS-25148-L100), but selection is NOT the generic template walk — the audio
  // subsystem places them only when the deterministic audio chain (checks/audio-chain.ts) proves the
  // whole controller→amplifier→speaker path; otherwise the honest omission surface stands.
  speaker: ['speaker'],
  'audio-amplifier': ['audio-amplifier'],
  // Increment C (#25 evidence): formerly starving tags, now SERVED by fixture parts + templates.
  // rotary-encoder was #42-fixtureless above until its EC11 fixture landed here.
  'rotary-encoder': ['rotary-encoder'],
  buzzer: ['buzzer'],
  distance: ['distance-sensor'],
  'sd-storage': ['sd-card-module'],
  // Increment D (#46): the formerly tag-less classes — gps + reed-switch, tag and part together.
  gps: ['gps-module'],
  'reed-switch': ['reed-switch'],
};

/** Controlled category for a Part via exact lookup, or undefined if its category is unmapped. */
export function partCategoryOf(part: Part): PartCategory | undefined {
  return CATEGORY_TO_ENUM[part.category];
}

/**
 * Tags the selected MCU itself provides — FAMILY-AWARE (#35 carve-out): intrinsic only when the selected
 * `mcu.family` is in `providedBy`; otherwise the tag falls through to the unmapped path (violated) —
 * an atmega + wifi request is genuinely unfulfillable (no radio on the chip, no wifi module in the
 * catalog), and an affirmative "provided by the MCU" claim there would be a false capability assurance.
 * Family `none`/`other` likewise falls through: a cautious flag beats a false assurance.
 * `reason` = the renderable explanation. DISJOINT from FUNCTION_ALLOWED_CATEGORIES by invariant (the
 * rule tests this carve-out first; overlap would silently shadow the mapped test). Sibling concept to
 * io-consumption.ts's MCU_INTRINSIC_IO — that table is FIELD-keyed for the io audit; this one is
 * TAG-keyed for job-fitness and the coverage walk.
 */
export const MCU_INTRINSIC_TAGS: Partial<Record<FunctionTag, { providedBy: McuFamily[]; reason: string }>> = {
  wifi: { providedBy: ['esp32'], reason: 'provided by the microcontroller itself' },
  ble: { providedBy: ['esp32'], reason: 'provided by the microcontroller itself' },
};

/**
 * The intrinsic reason for a tag on the SELECTED family, or undefined when not intrinsic (unknown tag,
 * or a family outside `providedBy`). The single membership implementation shared by BOTH walks —
 * job-fitness (the oracle) and select()'s coverage block — so they cannot drift (#35's failure mode).
 */
export function mcuIntrinsicReason(tag: FunctionTag, family: McuFamily): string | undefined {
  const entry = MCU_INTRINSIC_TAGS[tag];
  return entry !== undefined && entry.providedBy.includes(family) ? entry.reason : undefined;
}
