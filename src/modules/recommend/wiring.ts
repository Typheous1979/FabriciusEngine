// WIRING REGISTRY (ADR-0014). A PartCategory -> wiring-template map: each template describes a
// peripheral category's pins, the support parts it co-selects, and how it wires into the design
// (rails, a GPIO signal net). serialize() drives ALL peripheral wiring (sensor/led/relay) through
// this registry — there is no per-kind hardcoded wiring path. The infrastructure boundary (ADR-0014):
//   - The MCU is the rail source + GPIO provider — it IS the WireContext the templates wire INTO, not
//     a peripheral template.
//   - The resistor is a template-consumed SUPPORT part (the LED's series resistor), never a standalone
//     peripheral; its pins live here so wiring is uniformly registry-defined.
//   - The I²C pull-up pass stays a serialize() framework pass (bus infrastructure, driven by io.i2c,
//     not a function tag) — see JOURNAL. It consumes RESISTOR_PINS from here.
// Both select() (which parts) and serialize() (how they wire) read this registry.

import type { Pin, NetlistComponent, Net, NetConnection } from '../../shared/models';
import type { FunctionTag } from '../../shared/models/requirements';
import type { PartCategory } from '../../shared/models/part-category';

/**
 * The infrastructure a template wires INTO. The MCU is the rail source + GPIO provider (not a
 * peripheral): `allocGpio()` adds a fresh GPIO pin to the MCU component and returns its id (or null
 * if there is no MCU). Templates push power pins onto `vcc`/`gnd` and signal/support nets onto `nets`
 * (serialize() unshifts the VCC rail to the front and pushes the GND rail to the back at the end).
 */
export interface WireContext {
  mcuRef: string | null;
  allocGpio(): string | null;
  vcc: NetConnection[];
  gnd: NetConnection[];
  nets: Net[];
  /**
   * Register an I²C peripheral's SDA/SCL pins so the bus-infrastructure pass ties them onto the SAME
   * bus net as the pull-ups (the registry-meets-bus integration; ADR-0014). A non-I²C peripheral never
   * calls this, so the bus nets stay byte-identical for designs without an I²C device.
   */
  joinI2c(deviceRef: string, sdaPin: string, sclPin: string): void;
}

/** A support part a template co-selects (e.g. the LED's series current-limiting resistor). */
export interface SupportSpec {
  category: PartCategory;
  kind: string;
  refPrefix: string;
  role: string;
  pins: () => Pin[];
}

/** A part-category's wiring behavior: its pins, the support parts it needs, and how it connects. */
export interface WiringTemplate {
  /** NetlistComponent.kind label. */
  kind: string;
  /** Ref-allocator prefix (EE refdes: 'U' MCU/sensor, 'D' diode/LED, 'R' resistor, 'K' relay). */
  refPrefix: string;
  /** BOM/role label. The sensor template folds the function tag in; others are fixed. */
  role: (fn: FunctionTag) => string;
  /** The part's own pins (fresh list per component — `allocGpio` mutates the MCU's). */
  pins: () => Pin[];
  /** Support parts to co-select alongside the main part. */
  support?: readonly SupportSpec[];
  /** Wire the main component (+ its selected support components) into the netlist. */
  wire(main: NetlistComponent, support: NetlistComponent[], ctx: WireContext): void;
}

// ---- pin factories (a fresh Pin[] per component) --------------------------------------------------
const powerPin = (): Pin => ({ id: 'VCC', name: 'VCC', role: 'power' });
const groundPin = (): Pin => ({ id: 'GND', name: 'GND', role: 'GND' });

/** MCU pins (infrastructure — the rail source). GPIO/I²C pins are appended during serialize(). */
export const MCU_PINS = (): Pin[] => [powerPin(), groundPin()];

/** Resistor pins (a template-consumed support part + the I²C pull-up framework pass). */
export const RESISTOR_PINS = (): Pin[] => [
  { id: '1', name: 'pin1', role: 'passive' },
  { id: '2', name: 'pin2', role: 'passive' },
];

const SENSOR_PINS = (): Pin[] => [powerPin(), groundPin(), { id: 'DATA', name: 'DATA', role: 'signal' }];

const LED_PINS = (): Pin[] => [
  { id: 'A', name: 'anode', role: 'signal' },
  { id: 'K', name: 'cathode', role: 'passive' },
];

const RELAY_PINS = (): Pin[] => [
  powerPin(),
  groundPin(),
  { id: 'IN', name: 'IN', role: 'signal' }, // logic-level control input, driven directly by a GPIO
  // Switched-load contacts: the OUTPUT side, not wired to the MCU. They float as passive (netlist-graph
  // only requires power/GND pins to be tied — floating contacts are clean).
  { id: 'COM', name: 'COM', role: 'passive' },
  { id: 'NO', name: 'NO', role: 'passive' },
  { id: 'NC', name: 'NC', role: 'passive' },
];

const BUTTON_PINS = (): Pin[] => [
  // A pushbutton is a passive 2-terminal switch: term1 to the GPIO signal node, term2 to GND.
  { id: '1', name: 'term1', role: 'passive' },
  { id: '2', name: 'term2', role: 'passive' },
];

const OLED_PINS = (): Pin[] => [
  powerPin(),
  groundPin(),
  { id: 'SDA', name: 'SDA', role: 'signal' },
  { id: 'SCL', name: 'SCL', role: 'signal' },
];

/** The LED's series current-limiting resistor — the canonical support part. */
const RESISTOR_SUPPORT: SupportSpec = {
  category: 'resistor',
  kind: 'resistor',
  refPrefix: 'R',
  role: 'current-limiting resistor',
  pins: RESISTOR_PINS,
};

/** A pull-up resistor for a digital input (the button's) — same part as RESISTOR_SUPPORT, distinct role. */
const PULLUP_SUPPORT: SupportSpec = {
  category: 'resistor',
  kind: 'resistor',
  refPrefix: 'R',
  role: 'pull-up resistor',
  pins: RESISTOR_PINS,
};

// ---- templates ------------------------------------------------------------------------------------

/** Sensor: VCC/GND to the rails, DATA to a fresh MCU GPIO. */
const SENSOR: WiringTemplate = {
  kind: 'sensor',
  refPrefix: 'U',
  role: (fn) => `${fn} sensor`,
  pins: SENSOR_PINS,
  wire(main, _support, ctx) {
    ctx.vcc.push({ component: main.ref, pin: 'VCC' });
    ctx.gnd.push({ component: main.ref, pin: 'GND' });
    const gpio = ctx.allocGpio();
    if (gpio && ctx.mcuRef) {
      ctx.nets.push({
        name: `${main.ref}_DATA`,
        connections: [
          { component: ctx.mcuRef, pin: gpio },
          { component: main.ref, pin: 'DATA' },
        ],
      });
    }
  },
};

/**
 * LED: cathode to GND, anode driven from a fresh GPIO THROUGH a series current-limiting resistor
 * (direct GPIO->anode only if the catalog has no resistor — degraded, caught by led-series-resistor).
 */
const LED: WiringTemplate = {
  kind: 'led',
  refPrefix: 'D',
  role: () => 'indicator LED',
  pins: LED_PINS,
  support: [RESISTOR_SUPPORT],
  wire(main, support, ctx) {
    ctx.gnd.push({ component: main.ref, pin: 'K' });
    const gpio = ctx.allocGpio();
    const resistor = support[0];
    if (gpio && resistor) {
      ctx.nets.push({
        name: `${main.ref}_DRIVE`,
        connections: [
          { component: ctx.mcuRef ?? '', pin: gpio },
          { component: resistor.ref, pin: '1' },
        ],
      });
      ctx.nets.push({
        name: `${main.ref}_ANODE`,
        connections: [
          { component: resistor.ref, pin: '2' },
          { component: main.ref, pin: 'A' },
        ],
      });
    } else if (gpio) {
      ctx.nets.push({
        name: `${main.ref}_DRIVE`,
        connections: [
          { component: ctx.mcuRef ?? '', pin: gpio },
          { component: main.ref, pin: 'A' },
        ],
      });
    }
  },
};

/**
 * Relay MODULE (NOT a bare coil): VCC/GND to the rails, the logic-level IN to a fresh GPIO. The
 * switched contacts (COM/NO/NC) are the load side — not wired to the MCU; they float as passive.
 * Modeling a MODULE folds the driver transistor + flyback diode into the part — a deliberate SAFETY
 * choice the structural oracle CANNOT distinguish from an unsafe bare-coil topology (a bare coil
 * driven directly from a 3.3V GPIO would over-draw the GPIO and lack flyback). See JOURNAL / ADR-0014
 * safety pack: this is enforced by human design judgment, not by any v1 check.
 */
const RELAY: WiringTemplate = {
  kind: 'relay',
  refPrefix: 'K', // K = relay refdes (EE convention)
  role: () => 'relay module',
  pins: RELAY_PINS,
  wire(main, _support, ctx) {
    ctx.vcc.push({ component: main.ref, pin: 'VCC' });
    ctx.gnd.push({ component: main.ref, pin: 'GND' });
    const gpio = ctx.allocGpio();
    if (gpio && ctx.mcuRef) {
      ctx.nets.push({
        name: `${main.ref}_IN`,
        connections: [
          { component: ctx.mcuRef, pin: gpio },
          { component: main.ref, pin: 'IN' },
        ],
      });
    }
  },
};

/**
 * Pushbutton (digital input). Modeled with an EXPLICIT external pull-up resistor (active-low): term2 to
 * GND; term1, the pull-up bottom, and a fresh GPIO share one signal net; the pull-up top to VCC. When
 * the button is open the GPIO is held HIGH through the resistor; when pressed it is pulled to GND. The
 * external pull-up is chosen over relying on the MCU's INTERNAL pull-up because the latter is a firmware
 * config invisible to the netlist — and a fully floating input (no pull at all) is a real hobbyist bug
 * the structural oracle cannot catch (netlist-graph only checks power/GND pins; ADR-0013 §10). The
 * explicit resistor keeps the pull VISIBLE and reviewable. (Degraded GPIO-direct fallback only if the
 * catalog has no resistor — then the internal pull-up IS relied upon, a documented simplification.)
 */
const BUTTON: WiringTemplate = {
  kind: 'button',
  refPrefix: 'SW', // SW = switch refdes (EE convention)
  role: () => 'pushbutton',
  pins: BUTTON_PINS,
  support: [PULLUP_SUPPORT],
  wire(main, support, ctx) {
    ctx.gnd.push({ component: main.ref, pin: '2' });
    const gpio = ctx.allocGpio();
    const pullup = support[0];
    if (gpio && pullup) {
      ctx.vcc.push({ component: pullup.ref, pin: '1' });
      ctx.nets.push({
        name: `${main.ref}_SIGNAL`,
        connections: [
          { component: ctx.mcuRef ?? '', pin: gpio },
          { component: main.ref, pin: '1' },
          { component: pullup.ref, pin: '2' },
        ],
      });
    } else if (gpio) {
      // No catalog resistor: GPIO-direct, relying on the MCU internal pull-up (documented simplification).
      ctx.nets.push({
        name: `${main.ref}_SIGNAL`,
        connections: [
          { component: ctx.mcuRef ?? '', pin: gpio },
          { component: main.ref, pin: '1' },
        ],
      });
    }
  },
};

/**
 * I²C OLED display: VCC/GND to the rails; SDA/SCL join the I²C bus via ctx.joinI2c — the
 * bus-infrastructure pass then ties them onto the SAME I2C{n}_SDA/SCL net as the pull-ups. No
 * double-wire: the template contributes only the join; the pass owns the bus net. This is the first
 * peripheral to meet the bus pass (ADR-0014). Models a 3.3 V module so it matches a 3.3 V rail.
 */
const OLED: WiringTemplate = {
  kind: 'oled',
  refPrefix: 'DS', // DS = display refdes
  role: () => 'OLED display',
  pins: OLED_PINS,
  wire(main, _support, ctx) {
    ctx.vcc.push({ component: main.ref, pin: 'VCC' });
    ctx.gnd.push({ component: main.ref, pin: 'GND' });
    ctx.joinI2c(main.ref, 'SDA', 'SCL');
  },
};

/** Generic I²C module pins (LCD backpack, RTC module): rails + SDA/SCL — the same shape as the OLED's. */
const I2C_MODULE_PINS = (): Pin[] => [
  powerPin(),
  groundPin(),
  { id: 'SDA', name: 'SDA', role: 'signal' },
  { id: 'SCL', name: 'SCL', role: 'signal' },
];

/**
 * I²C character LCD (16x2 + PCF8574 backpack): VCC/GND to the rails; SDA/SCL join the shared bus via
 * ctx.joinI2c. Template-only — the property the OLED increment proved: a subsequent I²C peripheral
 * needs NO serialize() change (#21 vocabulary increment).
 */
const LCD: WiringTemplate = {
  kind: 'lcd',
  refPrefix: 'DS', // DS = display refdes (same convention as the OLED)
  role: () => 'character LCD display',
  pins: I2C_MODULE_PINS,
  wire(main, _support, ctx) {
    ctx.vcc.push({ component: main.ref, pin: 'VCC' });
    ctx.gnd.push({ component: main.ref, pin: 'GND' });
    ctx.joinI2c(main.ref, 'SDA', 'SCL');
  },
};

/** I²C real-time clock (DS3231-class module): rails + joinI2c — the same template-only shape as the LCD. */
const RTC: WiringTemplate = {
  kind: 'rtc',
  refPrefix: 'U', // generic IC-module refdes
  role: () => 'RTC module',
  pins: I2C_MODULE_PINS,
  wire(main, _support, ctx) {
    ctx.vcc.push({ component: main.ref, pin: 'VCC' });
    ctx.gnd.push({ component: main.ref, pin: 'GND' });
    ctx.joinI2c(main.ref, 'SDA', 'SCL');
  },
};

// ---- Increment C templates (#25 evidence) — the served formerly-starving categories ----------------

/**
 * Active buzzer MODULE (Increment C): mirrored from RELAY/SENSOR — VCC/GND to the rails, the
 * logic-level IN to a fresh GPIO. Module convention (driver folded in), matching the relay's safety
 * rationale: a bare magnetic buzzer coil off a GPIO would over-draw it.
 */
const BUZZER: WiringTemplate = {
  kind: 'buzzer',
  refPrefix: 'BZ', // BZ = buzzer refdes
  role: () => 'buzzer module',
  pins: (): Pin[] => [powerPin(), groundPin(), { id: 'IN', name: 'IN', role: 'signal' }],
  wire(main, _support, ctx) {
    ctx.vcc.push({ component: main.ref, pin: 'VCC' });
    ctx.gnd.push({ component: main.ref, pin: 'GND' });
    const gpio = ctx.allocGpio();
    if (gpio && ctx.mcuRef) {
      ctx.nets.push({
        name: `${main.ref}_IN`,
        connections: [
          { component: ctx.mcuRef, pin: gpio },
          { component: main.ref, pin: 'IN' },
        ],
      });
    }
  },
};

/**
 * Rotary encoder (Increment C) — NOVEL net shape: a bare EC11 quadrature encoder. Common (C) to GND;
 * A and B each on their own fresh-GPIO net (`{ref}_A`, `{ref}_B`) — matches the pre-existing
 * CATEGORY_IO_CONSUMPTION entry (digitalIn: 2). No pull-ups modeled: quadrature inputs conventionally
 * use the MCU's internal pulls, and unlike the pushbutton there is no #17-class floating-input rule
 * over encoder pins to satisfy — a documented simplification, mirroring the BUTTON's degraded branch.
 * An integrated push-switch is deliberately NOT modeled (a separate `button` request; see
 * io-consumption.ts).
 */
const ENCODER: WiringTemplate = {
  kind: 'encoder',
  refPrefix: 'SW', // switch-family refdes (electromechanical, like the pushbutton)
  role: () => 'rotary encoder',
  pins: (): Pin[] => [
    { id: 'A', name: 'A', role: 'signal' },
    { id: 'B', name: 'B', role: 'signal' },
    { id: 'C', name: 'common', role: 'passive' },
  ],
  wire(main, _support, ctx) {
    ctx.gnd.push({ component: main.ref, pin: 'C' });
    for (const pin of ['A', 'B'] as const) {
      const gpio = ctx.allocGpio();
      if (gpio && ctx.mcuRef) {
        ctx.nets.push({
          name: `${main.ref}_${pin}`,
          connections: [
            { component: ctx.mcuRef, pin: gpio },
            { component: main.ref, pin: pin },
          ],
        });
      }
    }
  },
};

/**
 * HC-SR04 distance sensor (Increment C) — NOVEL net shape: VCC/GND to the rails; TRIG (an MCU output)
 * and ECHO (an MCU input) each on their own fresh-GPIO net (`{ref}_TRIG`, `{ref}_ECHO`) — matches
 * CATEGORY_IO_CONSUMPTION (digitalOut: 1 + digitalIn: 1). The part's honest 5 V supply_voltage makes
 * constraint-supply-rail fire on 3.3 V builds (#23); the ECHO-pin level constraint on 3.3 V MCUs is
 * documented on the fixture — no v1 check models per-pin logic levels.
 */
const DISTANCE: WiringTemplate = {
  kind: 'distance',
  refPrefix: 'U',
  role: () => 'distance sensor',
  pins: (): Pin[] => [
    powerPin(),
    groundPin(),
    { id: 'TRIG', name: 'TRIG', role: 'signal' },
    { id: 'ECHO', name: 'ECHO', role: 'signal' },
  ],
  wire(main, _support, ctx) {
    ctx.vcc.push({ component: main.ref, pin: 'VCC' });
    ctx.gnd.push({ component: main.ref, pin: 'GND' });
    for (const pin of ['TRIG', 'ECHO'] as const) {
      const gpio = ctx.allocGpio();
      if (gpio && ctx.mcuRef) {
        ctx.nets.push({
          name: `${main.ref}_${pin}`,
          connections: [
            { component: ctx.mcuRef, pin: gpio },
            { component: main.ref, pin: pin },
          ],
        });
      }
    }
  },
};

/**
 * microSD SPI module (Increment C) — NOVEL net shape: VCC/GND to the rails; CS/MOSI/MISO/SCK each on
 * their own fresh-GPIO point-to-point net (`{ref}_CS` …) — matches CATEGORY_IO_CONSUMPTION (spi: 1).
 * SINGLE-DEVICE SCOPE by design: there is no SPI bus-sharing pass (the I²C pass has no SPI sibling),
 * so a second SPI device would get its own four nets rather than a shared bus — acceptable for
 * point-to-point, deliberately not a bus model.
 */
const SDCARD: WiringTemplate = {
  kind: 'sdcard',
  refPrefix: 'U',
  role: () => 'SD card module',
  pins: (): Pin[] => [
    powerPin(),
    groundPin(),
    { id: 'CS', name: 'CS', role: 'signal' },
    { id: 'MOSI', name: 'MOSI', role: 'signal' },
    { id: 'MISO', name: 'MISO', role: 'signal' },
    { id: 'SCK', name: 'SCK', role: 'signal' },
  ],
  wire(main, _support, ctx) {
    ctx.vcc.push({ component: main.ref, pin: 'VCC' });
    ctx.gnd.push({ component: main.ref, pin: 'GND' });
    for (const pin of ['CS', 'MOSI', 'MISO', 'SCK'] as const) {
      const gpio = ctx.allocGpio();
      if (gpio && ctx.mcuRef) {
        ctx.nets.push({
          name: `${main.ref}_${pin}`,
          connections: [
            { component: ctx.mcuRef, pin: gpio },
            { component: main.ref, pin: pin },
          ],
        });
      }
    }
  },
};

/**
 * GPS module (Increment D, #46) — NOVEL net shape: VCC/GND to the rails; TX and RX each on their own
 * fresh-GPIO point-to-point net (`{ref}_TX`, `{ref}_RX`), pins named from the MODULE's perspective.
 * STATED LIMIT: there is no uart-typed pin model (the I²C SDA/SCL master-pin pass has no UART
 * sibling), so the MCU-side pins are ordinary GPIO-role pins; io.uart is exempt from the audit
 * (MCU-intrinsic), so the consumption entry is documented truth only — see io-consumption.ts.
 */
const GPS: WiringTemplate = {
  kind: 'gps',
  refPrefix: 'U',
  role: () => 'GPS module',
  pins: (): Pin[] => [
    powerPin(),
    groundPin(),
    { id: 'TX', name: 'TX', role: 'signal' },
    { id: 'RX', name: 'RX', role: 'signal' },
  ],
  wire(main, _support, ctx) {
    ctx.vcc.push({ component: main.ref, pin: 'VCC' });
    ctx.gnd.push({ component: main.ref, pin: 'GND' });
    for (const pin of ['TX', 'RX'] as const) {
      const gpio = ctx.allocGpio();
      if (gpio && ctx.mcuRef) {
        ctx.nets.push({
          name: `${main.ref}_${pin}`,
          connections: [
            { component: ctx.mcuRef, pin: gpio },
            { component: main.ref, pin: pin },
          ],
        });
      }
    }
  },
};

/**
 * Reed switch + magnet set (Increment D, #46 rider) — MIRRORED FROM BUTTON verbatim: a passive
 * 2-terminal switch wired active-low through an explicit external pull-up (the pull stays visible
 * and reviewable — the BUTTON template's safety rationale applies unchanged). Same degraded
 * GPIO-direct fallback if the catalog has no resistor.
 */
const REED: WiringTemplate = {
  kind: 'reed-switch',
  refPrefix: 'SW',
  role: () => 'reed switch + magnet',
  pins: BUTTON_PINS,
  support: [PULLUP_SUPPORT],
  wire(main, support, ctx) {
    ctx.gnd.push({ component: main.ref, pin: '2' });
    const gpio = ctx.allocGpio();
    const pullup = support[0];
    if (gpio && pullup) {
      ctx.vcc.push({ component: pullup.ref, pin: '1' });
      ctx.nets.push({
        name: `${main.ref}_SIGNAL`,
        connections: [
          { component: ctx.mcuRef ?? '', pin: gpio },
          { component: main.ref, pin: '1' },
          { component: pullup.ref, pin: '2' },
        ],
      });
    } else if (gpio) {
      ctx.nets.push({
        name: `${main.ref}_SIGNAL`,
        connections: [
          { component: ctx.mcuRef ?? '', pin: gpio },
          { component: main.ref, pin: '1' },
        ],
      });
    }
  },
};

/**
 * The peripheral wiring registry: a resolved PartCategory -> its template. The three sensor categories
 * share the SENSOR template (many-to-one). MCU (infrastructure) and resistor (support) are NOT
 * peripherals and intentionally absent.
 */
export const WIRING_REGISTRY: Partial<Record<PartCategory, WiringTemplate>> = {
  'temperature-sensor': SENSOR,
  'temp-humidity-sensor': SENSOR,
  'humidity-sensor': SENSOR,
  led: LED,
  relay: RELAY,
  pushbutton: BUTTON,
  'oled-display': OLED,
  'lcd-display': LCD,
  'rtc-module': RTC,
  // Increment C (#25 evidence): the served formerly-starving categories.
  'rotary-encoder': ENCODER,
  buzzer: BUZZER,
  'distance-sensor': DISTANCE,
  'sd-card-module': SDCARD,
  // Increment D (#46): the formerly tag-less classes.
  'gps-module': GPS,
  'reed-switch': REED,
  // 'addressable-led-strip' has NO template on purpose: its category is deliberately part-less until the
  // multi-rail power model lands (#22), so select() resolves the tag to an honest coverage omission —
  // never a wired substitute (#21). 'speaker' and 'audio-amplifier' likewise stay templateless (the
  // audio-chain session, per the Increment C ratified split).
};
