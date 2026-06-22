// Controlled vocabularies for the job-fitness rule (M2 oracle redesign). The rule is an EXACT enum
// lookup, never fuzzy/similarity. Two hand-authored tables:
//   - CATEGORY_TO_ENUM: a Part's free-text catalog category -> a controlled PartCategory. Exact string
//     match. A BUILD-TIME INVARIANT (tests/evals-part-category) requires every fixture category to have
//     an entry, so an unmapped category is a build failure (extend the table), NEVER a runtime
//     "violated" (which would be a false defect). That invariant is what makes job-fitness
//     always-decidable.
//   - FUNCTION_ALLOWED_CATEGORIES: each Requirements function tag -> the PartCategories that provide it
//     (many-to-many). A tag with no entry (MCU-intrinsic like wifi/ble, or not-yet-in-catalog) is
//     not applicable and is skipped by the rule.
// No Part-schema change: this is a normalization layer over the existing free-text `category`.

import type { Part } from './part';
import type { FunctionTag } from './requirements';

export const PART_CATEGORIES = [
  'mcu',
  'temp-humidity-sensor',
  'temperature-sensor',
  'humidity-sensor',
  'led',
  'resistor',
  'oled-display',
  'relay',
  'pushbutton',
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
};

// Many-to-many: function tag -> the categories that satisfy it. Omitted tags are not applicable.
// (MCU-intrinsic: wifi, ble. Not-yet-in-catalog: soil-moisture, motion-pir, distance, light, motor-*,
// buzzer, rtc, sd-storage — add entries here when their fixtures + categories land.)
// ARRAY ORDER = SELECTION PREFERENCE: catalog-driven selection (firstInCategory) tries a tag's categories
// in order and takes the first catalog hit, so list the preferred category first (ADR-0014; JOURNAL 2026-06-22).
export const FUNCTION_ALLOWED_CATEGORIES: Partial<Record<FunctionTag, PartCategory[]>> = {
  temperature: ['temperature-sensor', 'temp-humidity-sensor'],
  humidity: ['humidity-sensor', 'temp-humidity-sensor'],
  'display-led': ['led'],
  'display-oled': ['oled-display'],
  relay: ['relay'],
  button: ['pushbutton'],
};

/** Controlled category for a Part via exact lookup, or undefined if its category is unmapped. */
export function partCategoryOf(part: Part): PartCategory | undefined {
  return CATEGORY_TO_ENUM[part.category];
}
