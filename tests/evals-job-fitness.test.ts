import { describe, it, expect } from 'vitest';
import { jobFitness, makeCheckContext, CHECK_REGISTRY } from '../src/checks';
import { applyRequirementsDefaults } from '../src/shared/models';
import type { McuFamily } from '../src/shared/models';
import type { Part, FunctionTag, BillOfMaterials, CheckContext } from '../src/checks';

// M2 oracle redesign, increment 2: the job-fitness rule — updated by #35: the rule now quantifies over
// ALL requested tags. An unmapped, non-intrinsic tag is a VIOLATION (the parts list cannot fulfill it —
// the oracle agrees with the coverage surface); an MCU-intrinsic tag (MCU_INTRINSIC_TAGS, family-aware)
// is satisfied by the selected MCU itself, never violated. Still quantifies over TAGS only (never parts),
// so untagged support parts can never trip it; still always-decidable (satisfied | violated, never unknown).

function part(mpn: string, category: string): Part {
  return { mpn, manufacturer: 'Acme', description: mpn, category, provider: 'fixture', providerPartId: `fx-${mpn}`, attributes: [] };
}

function ctxOf(functions: FunctionTag[], parts: Part[], family: McuFamily = 'esp32'): CheckContext {
  const bom: BillOfMaterials = { lines: parts.map((p) => ({ mpn: p.mpn, provider: p.provider, quantity: 1, role: 'part' })) };
  const map = new Map(parts.map((p) => [p.mpn, p]));
  const requirements = applyRequirementsDefaults({ functions, mcu: { family }, supply: { railVolts: 3.3, source: 'usb' } });
  return makeCheckContext({ requirements, bom, netlist: { components: [], nets: [] }, parts: map });
}

const DHT22 = part('DHT22', 'Temperature & Humidity Sensors'); // -> temp-humidity-sensor
const ESP32 = part('ESP32-WROOM-32', 'RF Microcontrollers'); // -> mcu
const UNO = part('ARDUINO-UNO-R3', 'Microcontrollers'); // -> mcu (no radio — the family-aware negative)
const LED = part('WP7113ID', 'LED Indication'); // -> led
const RES = part('CF14JT220R', 'Through Hole Resistors'); // -> resistor (support; satisfies no tag)

describe('job-fitness', () => {
  it('is registered', () => {
    expect(CHECK_REGISTRY.has('job-fitness')).toBe(true);
  });

  it('satisfied: a multi-function part covers multiple tags (DHT22 → temperature AND humidity)', () => {
    expect(jobFitness(ctxOf(['temperature', 'humidity'], [DHT22, ESP32])).status).toBe('satisfied');
  });

  it('violated: a requested capability has no matching part category (humidity, BOM has only an MCU)', () => {
    expect(jobFitness(ctxOf(['humidity'], [ESP32])).status).toBe('violated');
  });

  it('satisfied: display-led met by an LED; the support resistor does not trip the rule', () => {
    expect(jobFitness(ctxOf(['display-led'], [ESP32, LED, RES])).status).toBe('satisfied');
  });

  it('violated: only a support part present for a tag (resistor alone cannot satisfy display-led)', () => {
    expect(jobFitness(ctxOf(['display-led'], [ESP32, RES])).status).toBe('violated');
  });

  // #35 intent-preserving update (assertion unchanged, branch changed): wifi on an ESP32 is satisfied via
  // the family-aware MCU_INTRINSIC_TAGS carve-out — the MCU provides it — no longer via the old skip.
  it('satisfied (intrinsic): wifi on an esp32 is provided by the MCU itself, never violated', () => {
    expect(jobFitness(ctxOf(['wifi'], [ESP32])).status).toBe('satisfied');
  });

  // #35 family-aware negatives (NEW, red-then-green): intrinsic-for-esp32 does NOT mean intrinsic
  // everywhere — an atmega has no radio, and the catalog has no wifi module, so the request is genuinely
  // unfulfillable: violated with the unmapped annotation. Same for an unspecified MCU (a cautious flag
  // beats a false capability assurance).
  it('violated (#35, family-aware): wifi on an atmega — the MCU does not provide it, no module exists', () => {
    const res = jobFitness(ctxOf(['wifi'], [UNO], 'atmega328-arduino'));
    expect(res.status).toBe('violated');
    expect(res.detail).toContain('wifi (no category in the catalog)');
  });

  it('violated (#35, family-aware): wifi with family "none" — never assume a radio', () => {
    expect(jobFitness(ctxOf(['wifi'], [], 'none')).status).toBe('violated');
  });

  // #35 (NEW, red-then-green): an unmapped, non-intrinsic tag is a VIOLATION — the parts list cannot
  // fulfill it, and the oracle now says so (formerly skipped: the coverage/oracle asymmetry).
  it('violated (#35): an unmapped non-intrinsic tag (motor-servo) with the unmapped annotation', () => {
    const res = jobFitness(ctxOf(['motor-servo'], [ESP32]));
    expect(res.status).toBe('violated');
    expect(res.detail).toContain('motor-servo (no category in the catalog)');
  });

  it('violated (#35): the split detail annotates mapped-partless distinctly (display-lcd, no LCD part)', () => {
    const res = jobFitness(ctxOf(['display-lcd'], [ESP32]));
    expect(res.status).toBe('violated');
    expect(res.detail).toContain('display-lcd (no part in its category)');
  });

  it('mixed (#35): exactly the non-intrinsic unmapped tag is unmet — not the covered or intrinsic ones', () => {
    const res = jobFitness(ctxOf(['temperature', 'motor-servo', 'wifi'], [DHT22, ESP32]));
    expect(res.status).toBe('violated');
    expect(res.detail).toContain('motor-servo');
    expect(res.detail).not.toContain('temperature');
    expect(res.detail).not.toContain('wifi');
  });

  it('satisfied (vacuous): no function tags at all', () => {
    expect(jobFitness(ctxOf([], [ESP32, RES])).status).toBe('satisfied');
  });

  it('violated: an unmapped category never accidentally satisfies a tag', () => {
    expect(jobFitness(ctxOf(['temperature'], [part('WEIRD', 'Totally Unknown Category')])).status).toBe('violated');
  });

  it('never returns unknown (always-decidable)', () => {
    for (const fns of [['temperature'], ['humidity'], ['display-led'], ['wifi'], []] as FunctionTag[][]) {
      expect(jobFitness(ctxOf(fns, [DHT22, ESP32, LED, RES])).status).not.toBe('unknown');
    }
  });
});
