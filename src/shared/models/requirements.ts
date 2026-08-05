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

/**
 * The power SOURCE's voltage description (power-chain feasibility — the Pico/four-AA live finding).
 * ADDITIVE and OPTIONAL. `nominalVolts` records what was said ("about 6 V"); it may prove a violation
 * (nominal above an accepted maximum) but NEVER proves satisfaction — four fresh alkaline cells exceed
 * their 6 V nominal. Satisfaction needs `minVolts`+`maxVolts` explicitly, or a deterministic range
 * derived from a SUPPORTED `chemistry` + `cellCount` (shared/models/battery-chemistry.ts).
 * Insufficient bounds are `unknown`, never a guess.
 */
export interface SourceVolts {
  nominalVolts?: number;
  minVolts?: number;
  maxVolts?: number;
  chemistry?: string;
  cellCount?: number;
}

export const POWER_TRANSITION_MECHANISMS = ['part', 'board-intrinsic'] as const;
export type PowerTransitionMechanism = (typeof POWER_TRANSITION_MECHANISMS)[number];

/**
 * A DESCRIBED source→rail conversion step. This is a CLAIM, not proof — deliberately so: there is no
 * `verified` flag here and extraction can never mint one. Verification happens exclusively in
 * checks/power-chain.ts against catalog capability data (a converter part, or a board's pin/path-
 * specific intrinsic capability). An unverifiable claim assesses `unknown`; a claim contradicting the
 * proven accepted range assesses `violated`; a declared rail with no claim is `unknown` — a rail is
 * never its own evidence.
 */
export interface PowerTransition {
  /** The source voltage domain or upstream rail being converted FROM, when stated. */
  fromVolts?: number;
  /** The destination rail this step claims to produce. */
  toVolts: number;
  /** The claimed mechanism: a discrete converter part, or the board's own regulator. */
  via: PowerTransitionMechanism;
  /** The claimed part or board, verbatim where stated (display/audit only — never used as proof). */
  part?: string;
  /** The claimed input pin / named power path (e.g. "VSYS"), where stated. */
  inputPath?: string;
}

/**
 * A DIRECT source-to-input claim (operator live review of PR #93): the person wires the source
 * straight to a named power input on the controller and no conversion exists — "four AA cells to
 * the Arduino's VDD, no regulator". This is deliberately NOT a PowerTransition: a transition
 * asserts a CONVERSION producing a destination rail, and forcing a direct connection through it
 * fabricates both a mechanism ("the board's own power input") and a `toVolts` the person never
 * requested. Everything else the check needs already exists in the model — the bounded range in
 * `sourceVolts`, the destination family/part in `mcu` — so this carries only what is genuinely new.
 *
 * Like every claim here it is a CLAIM, never proof: checks/power-chain.ts judges it against the
 * resolved board's modeled input path and nothing else.
 */
export interface DirectInputClaim {
  /** The named input pin/path on the controller, verbatim ("VDD", "VIN", "VSYS"). */
  inputPath: string;
  /** True when the person explicitly refused a converter/regulator — BINDING downstream. */
  converterRefused?: boolean;
}

/** The roles source hardware can play. Exactly one today; additive by design. */
export const SOURCE_HARDWARE_ROLES = ['battery-holder'] as const;
export type SourceHardwareRole = (typeof SOURCE_HARDWARE_ROLES)[number];

/**
 * Physical SOURCE hardware the person named (operator root-cause ruling, PR #90): a battery holder
 * is not a conversion path and must never ride a transition's `part` or `inputPath` — those belong
 * to the CONVERTER. Verbatim capture like every claim; identity resolution happens downstream
 * through the shared exact resolver, and electrical data only ever comes from the resolved entry.
 */
export interface SourceHardware {
  role: SourceHardwareRole;
  /** The part as the person named it, verbatim (e.g. "Keystone Electronics 2478"). */
  part: string;
}

/** The audio capabilities a conversation can request (operator live review of PR #91, Test C):
 *  'simple-tone' is the only capability v1 hardware can satisfy; 'music-playback' (MP3/WAV/
 *  recorded clips/songs) and 'voice' need storage/decoding/stream hardware the model does not
 *  represent — capturing them STRUCTURALLY lets the eligibility gate refuse them deterministically
 *  instead of relying on free-text notes at generation time. */
export const AUDIO_CAPABILITIES = ['simple-tone', 'music-playback', 'voice'] as const;
export type AudioCapability = (typeof AUDIO_CAPABILITIES)[number];

/**
 * Structured audio intent (operator live review of PR #91, Tests A/B/C) — the smallest additive
 * representation of WHAT audio arrangement the person asked for. Like every captured claim this is
 * verbatim-faithful and NEVER proof: verification happens in checks/audio-chain.ts against catalog
 * data. Explicit user statements are BINDING: `amplifierRefused` forecloses amplifier selection
 * (never invented), `directToController` records the person's own direct-wiring claim, and
 * `forbiddenSupport` records hardware the person explicitly ruled out (never invented).
 */
export interface AudioIntent {
  capability?: AudioCapability;
  /** The speaker as the person named it, verbatim (e.g. "Same Sky CDS-25148-L100"). */
  speakerPart?: string;
  /** The amplifier as the person named it, verbatim (e.g. "TPA711"). */
  amplifierPart?: string;
  /** True when the person explicitly claimed a DIRECT controller-pin→speaker connection. */
  directToController?: boolean;
  /** True when the person explicitly refused an amplifier ("do not use an amplifier") — BINDING. */
  amplifierRefused?: boolean;
  /** Support hardware the person explicitly forbade (e.g. "SD card", "MP3 decoder"), verbatim. */
  forbiddenSupport?: string[];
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
  supply: {
    /** The controller's LOGIC rail. OPTIONAL by design (operator ruling on PR #95): a DIRECT
     *  source-to-input design declares no rail at all, and absence must be representable as
     *  absence — `0` would assert a 0 V rail, and a sentinel is not a fact. Legacy shapes that
     *  carried `0` to mean "unspecified" remain valid and are still treated as unspecified. */
    railVolts?: number;
    source: SupplySource;
    rails?: Rail[];
    /** Power-chain feasibility (additive): the source's voltage description. Presence ENGAGES the
     *  deterministic chain assessment; absence keeps legacy behavior byte-identical. */
    sourceVolts?: SourceVolts;
    /** Named physical source hardware (additive; operator root-cause fix): the holder's own home —
     *  never a transition's part/inputPath. Does NOT engage the chain assessment by itself. */
    sourceHardware?: SourceHardware[];
    /** Power-chain feasibility (additive): described source→rail conversion CLAIMS (never proof). */
    transitions?: PowerTransition[];
    /** A DIRECT source-to-input claim (additive): the source wired straight to a named controller
     *  input with NO conversion. Never expressed as a transition — see DirectInputClaim. */
    directInput?: DirectInputClaim;
  };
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
  /** Structured audio intent (additive, optional): requested capability, named hardware, and the
   *  binding explicit constraints (refusals / direct claims / forbidden support hardware). */
  audio?: AudioIntent;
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
  if (p.audio !== undefined) {
    req.audio = p.audio; // audio intent: preserved verbatim; NO default — absence is meaningful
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
      // railVolts is OPTIONAL: a direct source-to-input design declares no rail, and absence must
      // be expressible without a sentinel. `source` stays required.
      required: ['source'], // rails is OPTIONAL — the old {railVolts, source} shape stays valid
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
        // Power-chain feasibility — both ADDITIVE and OPTIONAL; the legacy shape stays valid. No
        // `verified` property exists on a transition BY DESIGN: extraction records claims, never proof.
        sourceVolts: {
          type: 'object',
          additionalProperties: false,
          properties: {
            nominalVolts: { type: 'number', minimum: 0 },
            minVolts: { type: 'number', minimum: 0 },
            maxVolts: { type: 'number', minimum: 0 },
            chemistry: { type: 'string' },
            cellCount: { type: 'integer', minimum: 1 },
          },
        },
        // Named physical source hardware (additive; operator root-cause fix): the battery holder's
        // own home. A holder is NOT a conversion path — transitions keep converter identity only.
        sourceHardware: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['role', 'part'],
            properties: {
              role: { enum: [...SOURCE_HARDWARE_ROLES] },
              part: { type: 'string' },
            },
          },
        },
        // A DIRECT source-to-input claim (additive): no conversion, no destination rail, no
        // toVolts — the bounded source and the destination part live in their own fields already.
        directInput: {
          type: 'object',
          additionalProperties: false,
          required: ['inputPath'],
          properties: {
            inputPath: { type: 'string', minLength: 1 },
            converterRefused: { type: 'boolean' },
          },
        },
        transitions: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['toVolts', 'via'],
            properties: {
              fromVolts: { type: 'number', minimum: 0 },
              toVolts: { type: 'number', minimum: 0 },
              via: { enum: [...POWER_TRANSITION_MECHANISMS] },
              part: { type: 'string' },
              inputPath: { type: 'string' },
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
    // Structured audio intent (additive, optional; operator live review of PR #91). Verbatim
    // capture, closed capability enum, no verified/satisfied flag BY DESIGN: extraction records
    // requests and explicit constraints; verification lives in checks/audio-chain.ts.
    audio: {
      type: 'object',
      additionalProperties: false,
      properties: {
        capability: { enum: [...AUDIO_CAPABILITIES] },
        speakerPart: { type: 'string' },
        amplifierPart: { type: 'string' },
        directToController: { type: 'boolean' },
        amplifierRefused: { type: 'boolean' },
        forbiddenSupport: { type: 'array', items: { type: 'string' } },
      },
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
