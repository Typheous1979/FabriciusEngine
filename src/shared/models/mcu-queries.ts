// MCU family→query resolution — the recommender's selection vocabulary for microcontrollers. Lives in the
// shared data layer beside part-category.ts so MCU selection is DATA, not recommender-core logic: adding a
// family is a fixture + an entry HERE, never a code change (the "selection is data" property, matching the
// peripheral vocabulary in part-category.ts; #30). Extracted from trivial-recommender.ts (was inline).
//
// MCU selection deliberately stays a FAMILY-keyed FREE-TEXT query, NOT searchByCategory: the PartCategory
// 'mcu' is too coarse to honor `req.mcu.family` — it would return the one-and-only mcu fixture for ANY
// family, mis-selecting e.g. an ESP32 for an rp2040 request. The family token selects the right part or
// nothing. Each token MUST be a substring of exactly one fixture (description/category/mpn/attrs) so
// resolution is unique and deterministic. Making the 'mcu' category itself family-aware is a separate,
// known piece of debt (the coarse-category note) — deliberately NOT addressed here.

import type { McuFamily } from './requirements';

export const MCU_QUERIES: Partial<Record<McuFamily, string>> = {
  esp32: 'esp32',
  'atmega328-arduino': 'atmega328',
  rp2040: 'rp2040',
};
