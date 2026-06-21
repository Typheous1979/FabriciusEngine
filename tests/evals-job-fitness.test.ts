import { describe, it, expect } from 'vitest';
import { jobFitness, makeCheckContext, CHECK_REGISTRY } from '../src/evals/checks';
import { applyRequirementsDefaults } from '../src/shared/models';
import type { Part, FunctionTag, BillOfMaterials, CheckContext } from '../src/evals/checks';

// M2 oracle redesign, increment 2: the job-fitness rule. For each requested function tag that maps to a
// discrete part category, the BOM must contain a part of an allowed category. Quantifies over TAGS only
// (never parts), so untagged support parts (resistors, caps) can never trip it. Always-decidable
// (satisfied | violated, never unknown) given the build-time category-coverage invariant (increment 1).

function part(mpn: string, category: string): Part {
  return { mpn, manufacturer: 'Acme', description: mpn, category, provider: 'fixture', providerPartId: `fx-${mpn}`, attributes: [] };
}

function ctxOf(functions: FunctionTag[], parts: Part[]): CheckContext {
  const bom: BillOfMaterials = { lines: parts.map((p) => ({ mpn: p.mpn, provider: p.provider, quantity: 1, role: 'part' })) };
  const map = new Map(parts.map((p) => [p.mpn, p]));
  const requirements = applyRequirementsDefaults({ functions, mcu: { family: 'esp32' }, supply: { railVolts: 3.3, source: 'usb' } });
  return makeCheckContext({ requirements, bom, netlist: { components: [], nets: [] }, parts: map });
}

const DHT22 = part('DHT22', 'Temperature & Humidity Sensors'); // -> temp-humidity-sensor
const ESP32 = part('ESP32-WROOM-32', 'RF Microcontrollers'); // -> mcu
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

  it('satisfied (vacuous): an MCU-intrinsic tag with no part mapping is skipped (wifi)', () => {
    expect(jobFitness(ctxOf(['wifi'], [ESP32])).status).toBe('satisfied');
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
