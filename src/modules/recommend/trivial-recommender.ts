// TrivialRecommender — the M1 implementation of the Recommender contract (ADR-0001). Deterministic,
// hardcoded logic: it maps a Requirements object onto real, catalog-resolvable parts and emits a
// schema-valid BillOfMaterials + Netlist. It does NOT judge whether the picks are *appropriate* —
// that semantic-quality work is M3, governed by the eval harness. M1's bar is schema-validity.
//
// ADR-0010 shape: `plan()` first builds a natural-language `rationale` (the "reason in prose" step)
// and then serializes the structured decision into the typed schema. `recommend()` returns the
// {bom, netlist} contract subset. In M3 the prose step becomes a real LlmClient.complete() call and
// serialization an extractStructured() call; the seam is already in place here.

import type {
  Requirements,
  McuFamily,
  Part,
  BillOfMaterials,
  BomLine,
  NetlistComponent,
  Pin,
  Net,
  NetConnection,
} from '../../shared/models';
import { FUNCTION_ALLOWED_CATEGORIES, type PartCategory } from '../../shared/models/part-category';
import type { ComponentSearchProvider } from '../search/component-search-provider';
import type { Recommender, RecommendationResult } from './recommender';
import { validateArtifact } from './validate';

/** A prose rationale plus the serialized artifacts (ADR-0010). Superset of RecommendationResult. */
export interface RecommendationPlan extends RecommendationResult {
  rationale: string;
}

// Selection (catalog-driven, ADR-0014). Function tags resolve through the controlled PartCategory
// vocabulary (FUNCTION_ALLOWED_CATEGORIES -> provider.searchByCategory), retiring the old free-text
// FUNCTION_QUERIES; resistors likewise via the 'resistor' category. A tag with no category mapping is
// not-applicable and skipped (sparsity first-class).
//
// MCU selection deliberately stays a FAMILY-keyed free-text query: the PartCategory 'mcu' is too coarse
// to honor `req.mcu.family` (it would return the one MCU fixture for ANY family, mis-selecting e.g. an
// ESP32 for an rp2040 request, where the family-keyed path correctly selects nothing). Not a clean
// category conversion — left as-is, not forced. A clean version needs a family->part resolution.
const MCU_QUERIES: Partial<Record<McuFamily, string>> = {
  esp32: 'esp32',
};
const RESISTOR_CATEGORY: PartCategory = 'resistor';

interface Selected {
  ref: string;
  kind: 'mcu' | 'sensor' | 'led' | 'resistor';
  part: Part;
  role: string;
}
interface LedGroup {
  led: Selected;
  resistor: Selected | null;
}
/** A declared I²C bus and its two pull-up resistors (SDA + SCL), tied to the VCC rail. */
interface I2cBus {
  index: number;
  sdaPullup: Selected;
  sclPullup: Selected;
}
interface Selection {
  mcu: Selected | null;
  sensors: Selected[];
  leds: LedGroup[];
  i2cBuses: I2cBus[];
}

function refAllocator() {
  const counts: Record<string, number> = {};
  return (prefix: string): string => {
    counts[prefix] = (counts[prefix] ?? 0) + 1;
    return `${prefix}${counts[prefix]}`;
  };
}

async function first(provider: ComponentSearchProvider, query: string): Promise<Part | null> {
  const hits = await provider.search(query);
  return hits[0] ?? null;
}

/**
 * First catalog part in ANY of the allowed categories (many-to-many), via the structured category
 * query. Categories are tried in order; the first one with a hit wins (e.g. temperature ->
 * ['temperature-sensor','temp-humidity-sensor'] takes a temperature-only sensor if present, else a
 * temp+humidity part). Exact controlled-vocabulary match — not free-text.
 */
async function firstInCategory(
  provider: ComponentSearchProvider,
  categories: readonly PartCategory[],
): Promise<Part | null> {
  for (const category of categories) {
    const hits = await provider.searchByCategory(category);
    if (hits[0]) {
      return hits[0];
    }
  }
  return null;
}

/** Step 1 — the decision: deterministically resolve real parts from the catalog. */
async function select(req: Requirements, provider: ComponentSearchProvider): Promise<Selection> {
  const ref = refAllocator();
  const seen = new Set<string>(); // mpns of functional parts, to avoid double-adding (e.g. temp + humidity -> DHT22)

  let mcu: Selected | null = null;
  let mcuPart: Part | null = null;
  if (req.mcu.part) {
    mcuPart = await provider.getByMpn(req.mcu.part);
  }
  if (!mcuPart && req.mcu.family !== 'none') {
    const q = MCU_QUERIES[req.mcu.family];
    if (q) {
      mcuPart = await first(provider, q);
    }
  }
  if (mcuPart) {
    mcu = { ref: ref('U'), kind: 'mcu', part: mcuPart, role: 'microcontroller' };
    seen.add(mcuPart.mpn);
  }

  const sensors: Selected[] = [];
  const leds: LedGroup[] = [];
  for (const fn of req.functions) {
    const categories = FUNCTION_ALLOWED_CATEGORIES[fn];
    if (!categories) {
      continue; // tag with no category mapping (MCU-intrinsic wifi/ble, or not-yet-in-catalog) — N/A
    }
    const part = await firstInCategory(provider, categories);
    if (!part || seen.has(part.mpn)) {
      continue; // no catalog part in any allowed category, or this part already covers an earlier tag
    }
    seen.add(part.mpn);

    if (fn === 'display-led') {
      const resistorPart = await firstInCategory(provider, [RESISTOR_CATEGORY]);
      const led: Selected = { ref: ref('D'), kind: 'led', part, role: 'indicator LED' };
      const resistor: Selected | null = resistorPart
        ? { ref: ref('R'), kind: 'resistor', part: resistorPart, role: 'current-limiting resistor' }
        : null;
      leds.push({ led, resistor });
    } else {
      sensors.push({ ref: ref('U'), kind: 'sensor', part, role: `${fn} sensor` });
    }
  }

  // I²C bus pull-ups: each declared bus (req.io.i2c) needs SDA + SCL pull-ups to VCC, or the bus
  // floats (the pullup-present rule). Needs an MCU (the VCC source / bus master) and a catalog resistor.
  const i2cBuses: I2cBus[] = [];
  if (mcu && req.io.i2c > 0) {
    const resistorPart = await firstInCategory(provider, [RESISTOR_CATEGORY]);
    if (resistorPart) {
      for (let i = 0; i < req.io.i2c; i += 1) {
        i2cBuses.push({
          index: i + 1,
          sdaPullup: { ref: ref('R'), kind: 'resistor', part: resistorPart, role: 'I²C SDA pull-up' },
          sclPullup: { ref: ref('R'), kind: 'resistor', part: resistorPart, role: 'I²C SCL pull-up' },
        });
      }
    }
  }

  return { mcu, sensors, leds, i2cBuses };
}

function flatten(sel: Selection): Selected[] {
  const out: Selected[] = [];
  if (sel.mcu) {
    out.push(sel.mcu);
  }
  out.push(...sel.sensors);
  for (const g of sel.leds) {
    out.push(g.led);
    if (g.resistor) {
      out.push(g.resistor);
    }
  }
  for (const bus of sel.i2cBuses) {
    out.push(bus.sdaPullup, bus.sclPullup);
  }
  return out;
}

/** Step 2 — reason in prose (ADR-0010). Deterministic in M1; an LlmClient.complete() call in M3. */
function reason(req: Requirements, sel: Selection): string {
  const lines = [`Suggested design for a ${req.projectType} project on a ${req.supply.railVolts}V rail.`];
  for (const s of flatten(sel)) {
    lines.push(`- ${s.ref} (${s.role}): ${s.part.mpn} — ${s.part.description}`);
  }
  if (flatten(sel).length === 0) {
    lines.push('- No catalog parts matched the stated requirements.');
  }
  if (sel.i2cBuses.length > 0) {
    lines.push(
      `I²C: ${sel.i2cBuses.length} bus(es), each with SDA and SCL pull-up resistors to VCC so the bus ` +
        "doesn't float.",
    );
  }
  lines.push(
    'Wiring: peripherals share the VCC and GND rails; each peripheral signal line goes to an MCU ' +
      'GPIO; LEDs are driven through a series current-limiting resistor. This is an unverified suggestion.',
  );
  return lines.join('\n');
}

const PINS: Record<Selected['kind'], () => Pin[]> = {
  mcu: () => [
    { id: 'VCC', name: 'VCC', role: 'power' },
    { id: 'GND', name: 'GND', role: 'GND' },
  ],
  sensor: () => [
    { id: 'VCC', name: 'VCC', role: 'power' },
    { id: 'GND', name: 'GND', role: 'GND' },
    { id: 'DATA', name: 'DATA', role: 'signal' },
  ],
  led: () => [
    { id: 'A', name: 'anode', role: 'signal' },
    { id: 'K', name: 'cathode', role: 'passive' },
  ],
  resistor: () => [
    { id: '1', name: 'pin1', role: 'passive' },
    { id: '2', name: 'pin2', role: 'passive' },
  ],
};

function toComponent(s: Selected): NetlistComponent {
  return { ref: s.ref, kind: s.kind, mpn: s.part.mpn, provider: s.part.provider, pins: PINS[s.kind]() };
}

/** Step 3 — serialize the decision into the typed BOM + Netlist schemas. */
function serialize(sel: Selection): Omit<RecommendationResult, 'claims'> {
  const all = flatten(sel);

  // BOM: aggregate quantity by (mpn, provider); a resistor shared across LEDs sums up.
  const bomByKey = new Map<string, BomLine>();
  for (const s of all) {
    // \u0000 delimiter: a deliberate NUL-byte key separator. Edit ONLY via a tool-generated escape (see NOTES/consulting-log.md) -- typing \u0000 directly is converted to a raw NUL by the harness and silently re-binaries this file.
    const key = `${s.part.mpn}\u0000${s.part.provider}`;
    const existing = bomByKey.get(key);
    if (existing) {
      existing.quantity += 1;
    } else {
      bomByKey.set(key, { mpn: s.part.mpn, provider: s.part.provider, quantity: 1, role: s.role });
    }
  }
  const bom: BillOfMaterials = { lines: [...bomByKey.values()] };

  // Netlist: one component per selected part, then power/GND rails + per-peripheral signal nets.
  const components: NetlistComponent[] = all.map(toComponent);
  const componentByRef = new Map(components.map((c) => [c.ref, c]));
  const nets: Net[] = [];

  const vcc: NetConnection[] = [];
  const gnd: NetConnection[] = [];
  if (sel.mcu) {
    vcc.push({ component: sel.mcu.ref, pin: 'VCC' });
    gnd.push({ component: sel.mcu.ref, pin: 'GND' });
  }

  let gpioN = 0;
  const allocGpio = (): string | null => {
    if (!sel.mcu) {
      return null;
    }
    gpioN += 1;
    const id = `GPIO${gpioN}`;
    componentByRef.get(sel.mcu.ref)?.pins.push({ id, name: id, role: 'GPIO' });
    return id;
  };

  for (const s of sel.sensors) {
    vcc.push({ component: s.ref, pin: 'VCC' });
    gnd.push({ component: s.ref, pin: 'GND' });
    const gpio = allocGpio();
    if (gpio) {
      nets.push({
        name: `${s.ref}_DATA`,
        connections: [{ component: sel.mcu!.ref, pin: gpio }, { component: s.ref, pin: 'DATA' }],
      });
    }
  }

  for (const { led, resistor } of sel.leds) {
    gnd.push({ component: led.ref, pin: 'K' });
    const gpio = allocGpio();
    if (gpio && resistor) {
      nets.push({
        name: `${led.ref}_DRIVE`,
        connections: [{ component: sel.mcu!.ref, pin: gpio }, { component: resistor.ref, pin: '1' }],
      });
      nets.push({
        name: `${led.ref}_ANODE`,
        connections: [{ component: resistor.ref, pin: '2' }, { component: led.ref, pin: 'A' }],
      });
    } else if (gpio) {
      nets.push({
        name: `${led.ref}_DRIVE`,
        connections: [{ component: sel.mcu!.ref, pin: gpio }, { component: led.ref, pin: 'A' }],
      });
    }
  }

  for (const bus of sel.i2cBuses) {
    if (!sel.mcu) {
      continue;
    }
    const mcuComp = componentByRef.get(sel.mcu.ref);
    const sdaPin = `SDA${bus.index}`;
    const sclPin = `SCL${bus.index}`;
    mcuComp?.pins.push({ id: sdaPin, name: sdaPin, role: 'signal' });
    mcuComp?.pins.push({ id: sclPin, name: sclPin, role: 'signal' });
    // Each pull-up: top to the VCC rail, bottom to its bus line. The VCC rail thus carries both a
    // power pin and the pull-up resistors, which is what pullup-present looks for.
    vcc.push({ component: bus.sdaPullup.ref, pin: '1' });
    vcc.push({ component: bus.sclPullup.ref, pin: '1' });
    nets.push({
      name: `I2C${bus.index}_SDA`,
      connections: [{ component: sel.mcu.ref, pin: sdaPin }, { component: bus.sdaPullup.ref, pin: '2' }],
    });
    nets.push({
      name: `I2C${bus.index}_SCL`,
      connections: [{ component: sel.mcu.ref, pin: sclPin }, { component: bus.sclPullup.ref, pin: '2' }],
    });
  }

  if (vcc.length > 0) {
    nets.unshift({ name: 'VCC', connections: vcc });
  }
  if (gnd.length > 0) {
    nets.push({ name: 'GND', connections: gnd });
  }

  return { bom, netlist: { components, nets } };
}

export class TrivialRecommender implements Recommender {
  async recommend(req: Requirements, provider: ComponentSearchProvider): Promise<RecommendationResult> {
    const { bom, netlist, claims } = await this.plan(req, provider);
    return { bom, netlist, claims };
  }

  /** Prose-then-serialize (ADR-0010): decide -> reason in prose -> serialize -> validate (ADR-0014). */
  async plan(req: Requirements, provider: ComponentSearchProvider): Promise<RecommendationPlan> {
    const sel = await select(req, provider);
    const rationale = reason(req, sel);
    const { bom, netlist } = serialize(sel);
    const claims = await validateArtifact(req, bom, netlist, provider);
    return { bom, netlist, claims, rationale };
  }
}
