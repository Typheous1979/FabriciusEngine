// M7 Layer 1 (#53) — the seeded Requirements generator. Produces SCHEMA-VALID objects across the whole
// input space the recon enumerated: full FunctionTag enum (deduped — the schema permits duplicates, the
// generator does not emit them), every McuFamily (resolvable / unresolvable / none / other), io counts
// 0..8 biased toward 0..4, scalar-only and 1..3-rail supplies over the fixture-realistic voltage set,
// minimal constraints. Degenerate-but-valid shapes (functions:[] + all-zero io) arise naturally from the
// zero biases and STAY IN — the ratified properties must hold there too. The mcu.part axis is included
// (absent-biased / exact-hit / unresolvable): the #52 conservation defects live on it, and P1 must be
// able to pressure that fix.
//
// SEED POLICY (operator-ratified): the seed is FIXED and committed — CI is byte-deterministic; on a
// failure fast-check prints the seed, the shrink path, and the minimal counterexample in the assertion
// error (visible verbatim in CI output). PROPERTY_RUNS overrides the case count for deeper local runs;
// CI leaves it unset (1,000).

import fc from 'fast-check';
import {
  PROJECT_TYPES,
  MCU_FAMILIES,
  SUPPLY_SOURCES,
  FUNCTION_TAGS,
  type Requirements,
} from '../../src/shared/models';

export const SEED = 20260705;
export const RUNS = Number(process.env.PROPERTY_RUNS ?? 1000);

/** io counts 0..8, biased toward 0..4 (realistic hobbyist scale; zero-heavy so sparsity is exercised). */
const arbIoCount = fc.oneof(
  { arbitrary: fc.integer({ min: 0, max: 4 }), weight: 3 },
  { arbitrary: fc.integer({ min: 5, max: 8 }), weight: 1 },
);

/** The fixture-realistic voltage set plus the 0 edge (the schema default). */
const arbVolts = fc.constantFrom(0, 3.3, 5, 9, 12);

/** mcu: family across ALL values; part absent-biased, else exact-hit or deliberately unresolvable. */
const arbMcu: fc.Arbitrary<Requirements['mcu']> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ family: fc.constantFrom(...MCU_FAMILIES) }) },
  {
    weight: 1,
    arbitrary: fc.record({
      family: fc.constantFrom(...MCU_FAMILIES),
      part: fc.constantFrom('ESP32-WROOM-32', 'NOT-A-CATALOG-PART'),
    }),
  },
);

/** supply: scalar-only (biased) or 1..3 declared rails over the same voltage set. */
const arbSupply: fc.Arbitrary<Requirements['supply']> = fc.oneof(
  { weight: 2, arbitrary: fc.record({ railVolts: arbVolts, source: fc.constantFrom(...SUPPLY_SOURCES) }) },
  {
    weight: 1,
    arbitrary: fc.record({
      railVolts: arbVolts,
      source: fc.constantFrom(...SUPPLY_SOURCES),
      rails: fc.array(fc.record({ volts: arbVolts }), { minLength: 1, maxLength: 3 }),
    }),
  },
);

const CONSTRAINT_CHOICES: Requirements['constraints'][] = [
  [],
  [{ kind: 'through-hole-only', value: true }],
  [{ kind: 'battery-powered', value: true }],
];

export const arbRequirements: fc.Arbitrary<Requirements> = fc.record({
  projectType: fc.constantFrom(...PROJECT_TYPES),
  mcu: arbMcu,
  supply: arbSupply,
  io: fc.record({
    digitalIn: arbIoCount,
    digitalOut: arbIoCount,
    analogIn: arbIoCount,
    pwmOut: arbIoCount,
    i2c: arbIoCount,
    spi: arbIoCount,
    uart: arbIoCount,
  }),
  functions: fc.uniqueArray(fc.constantFrom(...FUNCTION_TAGS), { maxLength: 6 }),
  constraints: fc.constantFrom(...CONSTRAINT_CHOICES),
});
