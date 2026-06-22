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

/** The LED's series current-limiting resistor — the canonical support part. */
const RESISTOR_SUPPORT: SupportSpec = {
  category: 'resistor',
  kind: 'resistor',
  refPrefix: 'R',
  role: 'current-limiting resistor',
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
};
