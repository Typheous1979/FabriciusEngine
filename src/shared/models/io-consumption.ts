// io-consumption vocabulary + audit (#42 Part 2a) — the backstop for requirements captured ONLY as io
// counts. The #42 blind spot: both omission walks (the recommender's coverage block and the job-fitness
// rule) quantify over FUNCTION TAGS, so a requirement that exists only as a count (three pots ->
// io.analogIn:3) is invisible and vanishes silently. This module holds the audit's ENTIRE vocabulary —
// which fields are audited, what each part category consumes, what the MCU itself satisfies — AND the
// audit function, so the two surfaces that consume it can never drift (the #35 lesson made structural):
//   - today: select()'s coverage region (modules/recommend) surfaces the result to the human;
//   - Part 2b (DEFERRED, gated on #24): a scored oracle rule in src/checks/ imports the SAME function.
// Layering: shared/models only (checks/ and modules/ both import downward into here).
//
// The audit is zero-vs-nonzero by design: it flags "declared N>0, accounted 0" and never arithmetic
// shortfalls — robust to #24 (io counts have no undetermined state and may be extraction-confabulated)
// and to benign over-provisioning. The surfaced wording states counts as DECLARED, never asserted true.

import type { IoCounts, FunctionTag } from './requirements';
import { FUNCTION_ALLOWED_CATEGORIES, type PartCategory } from './part-category';

/**
 * The audited io fields.
 * - i2c is EXEMPT: it already has its own count→artifact rule (pullup-present applies on io.i2c > 0),
 *   #17 made it presence-not-count (one shared bus regardless of magnitude), and auditing device
 *   membership would flag gi-i2c-golden's deliberate device-less shape.
 * - uart is exempt via MCU_INTRINSIC_IO below.
 */
export const AUDITED_IO_FIELDS = ['digitalIn', 'digitalOut', 'analogIn', 'pwmOut', 'spi'] as const;
export type AuditedIoField = (typeof AUDITED_IO_FIELDS)[number];

/**
 * io fields the MCU itself plausibly satisfies with no discrete part — exempt from the audit. The value
 * is the honest, renderable reason. Precedent: the wifi/ble "MCU-intrinsic" tag omissions in
 * FUNCTION_ALLOWED_CATEGORIES. This is a PRODUCT-POSTURE statement, not a per-part fact (the
 * ESP32-WROOM-32 fixture is a bare module; the Uno and Pico fixtures are USB dev boards) — it could
 * become part-attribute-driven later.
 */
export const MCU_INTRINSIC_IO: Partial<Record<keyof IoCounts, string>> = {
  uart: "serial console via the dev board's USB bridge",
};

/**
 * Per-category MCU-io consumption: a selected part of category X accounts for N of io field Y, per unit
 * (multiplied by the BOM quantity). Deliberate shape:
 *   - `mcu` and `resistor` are ABSENT BY DESIGN — provider and support part, never consumers (the
 *     job-fitness quantify-over-tags discipline, made structural: support parts cannot account for io).
 *   - `speaker` is EXPLICIT-EMPTY — considered, consumes no MCU io: in an audio chain the amplifier is
 *     the MCU-facing consumer; the speaker hangs off the amp's output.
 *   - Fixtureless categories (potentiometer, …) carry entries NOW: pre-fixture they can never appear
 *     in a BOM (contributing 0 — the flag direction needs no entry), but the entries drive the
 *     tag-fold dedup below and auto-account the day a fixture lands (proven by rotary-encoder, whose
 *     pre-existing entry engaged unchanged when Increment C landed its EC11 fixture).
 */
export const CATEGORY_IO_CONSUMPTION: Partial<Record<PartCategory, Partial<Record<keyof IoCounts, number>>>> = {
  pushbutton: { digitalIn: 1 }, // BUTTON template: 1 GPIO signal
  led: { digitalOut: 1 }, // LED template: 1 GPIO drive
  relay: { digitalOut: 1 }, // RELAY template: 1 GPIO -> IN
  // SENSOR template: 1 GPIO DATA line (DS18B20 1-Wire / DHT22 single-wire — digital data).
  'temperature-sensor': { digitalIn: 1 },
  'temp-humidity-sensor': { digitalIn: 1 },
  'humidity-sensor': { digitalIn: 1 },
  // I²C bus membership via joinI2c — documented truth; NOT audited in v1 (i2c exempt, see above).
  'oled-display': { i2c: 1 },
  'lcd-display': { i2c: 1 },
  'rtc-module': { i2c: 1 },
  'addressable-led-strip': { digitalOut: 1 }, // single data line (fixtureless, #22-gated part)
  potentiometer: { analogIn: 1 }, // fixtureless (#42 Part 1)
  'rotary-encoder': { digitalIn: 2 }, // quadrature A/B; a push-switch is a separate `button`
  'audio-amplifier': { pwmOut: 1 }, // the MCU-facing consumer of an audio chain
  speaker: {}, // explicit-empty: consumes the AMP's output, not MCU io
  // Increment C (#25 evidence): the served formerly-starving categories.
  buzzer: { digitalOut: 1 }, // BUZZER template: 1 GPIO -> IN (active module, relay convention)
  'distance-sensor': { digitalIn: 1, digitalOut: 1 }, // HC-SR04: ECHO in, TRIG out
  'sd-card-module': { spi: 1 }, // SPI device (single-device point-to-point wiring)
  // Increment D (#46): documented truth like the i2c entries — uart is NOT audited in v1
  // (MCU-intrinsic exempt), so this entry records the consumption and engages only if uart ever
  // becomes an audited field.
  'gps-module': { uart: 1 },
  'reed-switch': { digitalIn: 1 }, // the BUTTON topology: 1 GPIO signal
};

/**
 * A declared io count nothing selected accounts for — surfaced to the human, NEVER scored (Part 2b, the
 * oracle rule, is deferred and gated on #24). `request`/`reason` are pre-composed here (the same pattern
 * as the coverage lines, composed at emission); the count is stated as DECLARED, never asserted as truth.
 * Defined in shared/models (not beside UnmetRequest) because modules/recommend imports downward into here.
 */
export interface UnaccountedIo {
  field: keyof IoCounts;
  declared: number;
  request: string;
  reason: string;
}

/** Per-field hobbyist wording: the noun for the request line + the two-sided reason (#24-bounded). */
const FIELD_WORDING: Record<AuditedIoField, { noun: string; reason: string }> = {
  digitalIn: {
    noun: 'digital input',
    reason:
      'no part in this list uses a digital input — if you asked for buttons, switches, or digital sensors, they are missing here; if you did not, this may be over-counted',
  },
  digitalOut: {
    noun: 'digital output',
    reason:
      'no part in this list uses a digital output — if you asked for LEDs, relays, or other on/off devices, they are missing here; if you did not, this may be over-counted',
  },
  analogIn: {
    noun: 'analog input',
    reason:
      'no part in this list uses an analog input — if you asked for knobs, sliders, or plain-voltage sensors, they are missing here; if you did not, this may be over-counted',
  },
  pwmOut: {
    noun: 'PWM output',
    reason:
      'no part in this list uses a PWM output — if you asked for servos, motor speed control, or dimmable LEDs, they are missing here; if you did not, this may be over-counted',
  },
  spi: {
    noun: 'SPI connection',
    reason:
      'no part in this list uses SPI — if you asked for SPI displays, SD-card readers, or other SPI modules, they are missing here; if you did not, this may be over-counted',
  },
};

/**
 * The io-consumption audit (#42 Part 2a). Emits a line for each audited field F where:
 *   io[F] > 0  AND  accounted(F) === 0  AND  F is not MCU-intrinsic  AND  F is not FOLDED.
 *
 * accounted(F) = Σ over consumers of quantity × CATEGORY_IO_CONSUMPTION[category][F] — zero-vs-nonzero:
 * ANY consumption accounts (no arithmetic shortfall detection, by design).
 *
 * The FOLD (dedup): a field already explained by an unfulfilled MAPPED tag's coverage line must not
 * double-report — tag-side expected consumption is COMPOSED (FUNCTION_ALLOWED_CATEGORIES ×
 * CATEGORY_IO_CONSUMPTION), no second hand-table. The pots case: `potentiometer` unfulfilled -> its
 * category consumes analogIn -> the analogIn count is folded into the existing coverage line.
 * Documented residual: an UNMAPPED unfulfilled tag (motor-servo, motor-dc, …) has no categories to
 * compose through and cannot fold — e.g. motor-servo + pwmOut:4 yields BOTH the servo coverage line
 * and the pwmOut audit line. Honest-doubled beats silent; it self-heals the day the tag gets a
 * Part-1-style mapping + consumption entry (buzzer and sd-storage healed exactly this way in
 * Increment C).
 *
 * Pure and deterministic; output ordered by AUDITED_IO_FIELDS.
 */
export function auditUnaccountedIo(
  io: IoCounts,
  consumers: ReadonlyArray<{ category: PartCategory; quantity: number }>,
  unfulfilledMappedTags: ReadonlyArray<FunctionTag>,
): UnaccountedIo[] {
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

  const out: UnaccountedIo[] = [];
  for (const field of AUDITED_IO_FIELDS) {
    const declared = io[field];
    if (declared <= 0) {
      continue;
    }
    // Belt-and-suspenders: uart is not an audited field today, but if AUDITED_IO_FIELDS ever grows,
    // an MCU-intrinsic entry must still exempt it.
    if (MCU_INTRINSIC_IO[field] !== undefined) {
      continue;
    }
    const accounted = consumers.reduce(
      (sum, c) => sum + c.quantity * (CATEGORY_IO_CONSUMPTION[c.category]?.[field] ?? 0),
      0,
    );
    if (accounted > 0 || folded.has(field)) {
      continue;
    }
    const { noun, reason } = FIELD_WORDING[field];
    out.push({
      field,
      declared,
      request: `${declared} ${noun}${declared === 1 ? '' : 's'} (from the conversation)`,
      reason,
    });
  }
  return out;
}
