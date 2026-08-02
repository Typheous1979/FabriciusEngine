// Battery chemistry per-cell voltage ranges — the DATA that turns "chemistry + cell count" into a
// deterministic bounded source range (checks/power-chain.ts). Conservative full-envelope bounds:
// `maxVolts` is a FRESH cell (open-circuit / early-discharge — an alkaline AA measures up to ~1.65 V,
// which is exactly why "four AAs ≈ 6 V" must never be trusted at its nominal), `minVolts` is the
// end-of-discharge cutoff. A chemistry absent from this table derives NO range — the assessment stays
// `unknown` rather than guessing (fail-closed, ADR-0013 three-valued doctrine).
//
// Keys are the exact lowercase strings the extraction guidance names. Adding a chemistry is a data
// edit here, never recommender logic.

export interface CellVoltageRange {
  /** End-of-discharge per-cell voltage (V). */
  minVolts: number;
  /** Fresh-cell per-cell voltage (V) — open-circuit / early discharge, NOT the nominal. */
  maxVolts: number;
}

export const BATTERY_CELL_RANGES: Record<string, CellVoltageRange> = {
  alkaline: { minVolts: 0.9, maxVolts: 1.65 },
  nimh: { minVolts: 1.0, maxVolts: 1.45 },
  'li-ion': { minVolts: 3.0, maxVolts: 4.2 },
  lifepo4: { minVolts: 2.5, maxVolts: 3.65 },
};

/** The supported chemistry names, for prompts and messages. */
export const SUPPORTED_CHEMISTRIES = Object.keys(BATTERY_CELL_RANGES);
