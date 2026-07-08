// Requirements — the typed/enumerated design-intent object at the conversation->recommender
// boundary (ADR-0001, ADR-0003). Extraction is asserted by equality/containment, never by a judge.
// Scope fence: enumerated/typed fields only; `notes` is the sole free-text field and is excluded
// from assertions and scoring.

export const PROJECT_TYPES = [
  'sensor-logger', 'actuator-control', 'indicator-display', 'power-supply',
  'data-comm', 'audio', 'robotics', 'other',
] as const;
export type ProjectType = (typeof PROJECT_TYPES)[number];

export const MCU_FAMILIES = [
  'esp32', 'esp8266', 'rp2040', 'atmega328-arduino', 'stm32', 'none', 'other',
] as const;
export type McuFamily = (typeof MCU_FAMILIES)[number];

export const SUPPLY_SOURCES = ['usb', 'battery', 'mains-adapter', 'unspecified'] as const;
export type SupplySource = (typeof SUPPLY_SOURCES)[number];

/**
 * A declared supply rail (#22 multi-rail). ADDITIVE and OPTIONAL: `supply.railVolts` stays the required
 * primary scalar; `rails` (when present) enumerates the design's rails so the rail-consuming checks can
 * match each part to SOME declared rail instead of flattening to one number. Rail absence ⇒ single-rail,
 * and every check falls back to the scalar (byte-identical to pre-#22). Netlist rail identity is deferred
 * (this is checks-only), so `rails` covers part voltages, it does not assert which rail a part is wired to.
 */
export interface Rail {
  volts: number;
  name?: string;
}

export const FUNCTION_TAGS = [
  'temperature', 'humidity', 'soil-moisture', 'motion-pir', 'distance', 'light',
  'display-oled', 'display-lcd', 'display-led', 'addressable-led-strip', 'button', 'relay',
  'motor-dc', 'motor-servo', 'buzzer', 'rtc', 'sd-storage', 'wifi', 'ble',
  // #42 Part 1: part-classes live testing showed degrade silently to io counts / nearest tags.
  'potentiometer', 'rotary-encoder', 'speaker', 'audio-amplifier',
  // Increment D (#46, operator-signed): the classes both attended adversary runs proved invisible —
  // GPS (notes-routed, never a tag) and the reed switch (flattened or notes-routed).
  'gps', 'reed-switch',
] as const;
export type FunctionTag = (typeof FUNCTION_TAGS)[number];

export interface IoCounts {
  digitalIn: number;
  digitalOut: number;
  analogIn: number;
  pwmOut: number;
  i2c: number;
  spi: number;
  uart: number;
}

export type Constraint =
  | { kind: 'budget'; maxUsd: number }
  | { kind: 'battery-powered'; value: boolean }
  | { kind: 'max-current-ma'; value: number }
  | { kind: 'through-hole-only'; value: boolean }
  | { kind: 'form-factor'; value: string };

export interface Requirements {
  projectType: ProjectType;
  mcu: { family: McuFamily; part?: string };
  supply: { railVolts: number; source: SupplySource; rails?: Rail[] };
  io: IoCounts;
  functions: FunctionTag[];
  /**
   * Per-tag attribution (#50): how many parts of THAT tag the user explicitly asked for. OPTIONAL and
   * meaningful when absent — "extraction did not attribute" keeps the legacy io-field-driven quantity
   * byte-for-byte (the eval-compat contract). When present it caps BOM quantity, and any io counts
   * beyond the attributed sum surface honestly as an unattributed remainder. Extraction-declared like
   * the io counts (#24): the arithmetic only SURFACES, never blocks.
   */
  functionCounts?: Partial<Record<FunctionTag, number>>;
  constraints: Constraint[];
  notes?: string;
}

export const DEFAULT_IO: IoCounts = {
  digitalIn: 0, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0,
};

/**
 * Fill defaults for a partial extraction. `unspecified`/`none`/empty are first-class:
 * a dialogue may not pin every field. Keeps extraction deterministic and assertable.
 */
export function applyRequirementsDefaults(p: Partial<Requirements>): Requirements {
  const req: Requirements = {
    projectType: p.projectType ?? 'other',
    mcu: p.mcu ?? { family: 'none' },
    supply: p.supply ?? { railVolts: 0, source: 'unspecified' },
    io: { ...DEFAULT_IO, ...(p.io ?? {}) },
    functions: p.functions ?? [],
    constraints: p.constraints ?? [],
  };
  if (p.notes !== undefined) {
    req.notes = p.notes;
  }
  if (p.functionCounts !== undefined) {
    req.functionCounts = p.functionCounts; // #50: preserved verbatim; NO default — absence is meaningful
  }
  return req;
}

export const requirementsSchema = {
  $id: 'fabricius:requirements',
  type: 'object',
  additionalProperties: false,
  required: ['projectType', 'mcu', 'supply', 'io', 'functions', 'constraints'],
  properties: {
    projectType: { enum: [...PROJECT_TYPES] },
    mcu: {
      type: 'object',
      additionalProperties: false,
      required: ['family'],
      properties: {
        family: { enum: [...MCU_FAMILIES] },
        part: { type: 'string' },
      },
    },
    supply: {
      type: 'object',
      additionalProperties: false,
      required: ['railVolts', 'source'], // rails is OPTIONAL — the old {railVolts, source} shape stays valid
      properties: {
        railVolts: { type: 'number', minimum: 0 },
        source: { enum: [...SUPPLY_SOURCES] },
        rails: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['volts'],
            properties: {
              volts: { type: 'number', minimum: 0 },
              name: { type: 'string' },
            },
          },
        },
      },
    },
    io: {
      type: 'object',
      additionalProperties: false,
      required: ['digitalIn', 'digitalOut', 'analogIn', 'pwmOut', 'i2c', 'spi', 'uart'],
      properties: {
        digitalIn: { type: 'integer', minimum: 0 },
        digitalOut: { type: 'integer', minimum: 0 },
        analogIn: { type: 'integer', minimum: 0 },
        pwmOut: { type: 'integer', minimum: 0 },
        i2c: { type: 'integer', minimum: 0 },
        spi: { type: 'integer', minimum: 0 },
        uart: { type: 'integer', minimum: 0 },
      },
    },
    functions: { type: 'array', items: { enum: [...FUNCTION_TAGS] } },
    // #50: per-tag attribution — enum-keyed, each count ≥ 1 (a zero-count tag is a contradiction: list
    // the tag or do not). Optional; absence means "unattributed" and keeps legacy quantity behavior.
    functionCounts: {
      type: 'object',
      additionalProperties: false,
      properties: Object.fromEntries(FUNCTION_TAGS.map((t) => [t, { type: 'integer', minimum: 1 }])),
    },
    constraints: {
      type: 'array',
      items: {
        oneOf: [
          { type: 'object', additionalProperties: false, required: ['kind', 'maxUsd'], properties: { kind: { const: 'budget' }, maxUsd: { type: 'number', minimum: 0 } } },
          { type: 'object', additionalProperties: false, required: ['kind', 'value'], properties: { kind: { const: 'battery-powered' }, value: { type: 'boolean' } } },
          { type: 'object', additionalProperties: false, required: ['kind', 'value'], properties: { kind: { const: 'max-current-ma' }, value: { type: 'number', minimum: 0 } } },
          { type: 'object', additionalProperties: false, required: ['kind', 'value'], properties: { kind: { const: 'through-hole-only' }, value: { type: 'boolean' } } },
          { type: 'object', additionalProperties: false, required: ['kind', 'value'], properties: { kind: { const: 'form-factor' }, value: { type: 'string' } } },
        ],
      },
    },
    notes: { type: 'string' },
  },
};
