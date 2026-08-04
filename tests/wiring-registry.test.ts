// M5 wiring registry (ADR-0014). Peripheral wiring is uniformly registry-driven (sensor/led/relay).
// These tests pin:
//  (a) the registry maps each peripheral category to the right template (and excludes MCU/resistor);
//  (b) the MIGRATED archetypes (sensor/led) wire identically to the pre-registry topology (regression);
//  (c) the relay MODULE wires correctly — VCC/GND to the rails, IN to a GPIO, contacts float as passive;
//  (d) act-golden's Requirements produce a job-fitness-satisfying, structurally-valid, supply-rail-
//      matching design — proven against the real oracle rules, not just shape;
//  (e) the BUTTON wires active-low through an explicit external pull-up (the pull is visible, not firmware);
//  (f) the OLED joins the I²C bus — its SDA/SCL share the SAME bus net as the pull-ups (the registry
//      meets the bus-infrastructure pass) — and btn-golden + oled-golden are each green on the real oracle.

import { describe, it, expect } from 'vitest';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { WIRING_REGISTRY } from '../src/modules/recommend/wiring';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import type { ComponentSearchProvider } from '../src/modules/search/component-search-provider';
import { applyRequirementsDefaults, type Requirements } from '../src/shared/models/requirements';
import type { Net, Netlist } from '../src/shared/models/netlist';
import type { Part } from '../src/shared/models/part';
import { validateNetlist } from '../src/shared/models';
import { makeCheckContext } from '../src/checks/context';
import { runRules, applicableRuleIds } from '../src/checks/rule';
import { scoreScenario } from '../src/evals/scoring/scenario-score';
import {
  CHECK_PARTS_RESOLVABLE,
  CHECK_BOM_COMPLETENESS,
  CHECK_NETLIST_GRAPH,
} from '../src/checks/structural';
import { CHECK_JOB_FITNESS } from '../src/checks/job-fitness';
import { CHECK_CONSTRAINT_SUPPLY_RAIL } from '../src/checks/constraint';
import { CHECK_PULLUP_PRESENT } from '../src/checks/value';

const ESP = { mcu: { family: 'esp32' as const }, supply: { railVolts: 3.3, source: 'usb' as const } };
const recommender = new TrivialRecommender();
const provider = new FixtureComponentSearchProvider();

const netByName = (netlist: Netlist, name: string): Net | undefined =>
  netlist.nets.find((n) => n.name === name);
const onNet = (net: Net | undefined, ref: string, pin: string): boolean =>
  Boolean(net?.connections.some((c) => c.component === ref && c.pin === pin));

// act-golden's exact Requirements (the proof target).
const relayReq = applyRequirementsDefaults({
  projectType: 'actuator-control',
  ...ESP,
  functions: ['relay'],
  constraints: [],
});

// btn-golden / oled-golden exact Requirements (the last two M5 proof targets).
const btnReq = applyRequirementsDefaults({
  projectType: 'other',
  ...ESP,
  io: { digitalIn: 1 } as Requirements['io'],
  functions: ['button'],
  constraints: [],
});
const oledReq = applyRequirementsDefaults({
  projectType: 'indicator-display',
  ...ESP,
  io: { i2c: 1 } as Requirements['io'],
  functions: ['display-oled'],
  constraints: [],
});

// Run the REAL oracle rules over a recommended design (the oracle, not shape).
async function runOracle(req: Requirements) {
  const { bom, netlist } = await recommender.recommend(req, provider);
  const mpns = new Set<string>();
  bom.lines.forEach((l) => mpns.add(l.mpn));
  netlist.components.forEach((c) => {
    if (c.mpn !== undefined) mpns.add(c.mpn);
  });
  const parts = new Map<string, Part>();
  for (const mpn of mpns) {
    const part = await (provider as ComponentSearchProvider).getByMpn(mpn);
    if (part) parts.set(mpn, part);
  }
  const ctx = makeCheckContext({ requirements: req, bom, netlist, parts });
  const results = runRules(ctx);
  return { bom, netlist, results, applicable: applicableRuleIds(ctx), score: scoreScenario(results) };
}

describe('wiring registry — category → template map', () => {
  it('maps each peripheral category to its template kind', () => {
    expect(WIRING_REGISTRY['temperature-sensor']?.kind).toBe('sensor');
    expect(WIRING_REGISTRY['temp-humidity-sensor']?.kind).toBe('sensor');
    expect(WIRING_REGISTRY['humidity-sensor']?.kind).toBe('sensor');
    expect(WIRING_REGISTRY['led']?.kind).toBe('led');
    expect(WIRING_REGISTRY['relay']?.kind).toBe('relay');
    expect(WIRING_REGISTRY['lcd-display']?.kind).toBe('lcd'); // #21 vocabulary increment
    expect(WIRING_REGISTRY['rtc-module']?.kind).toBe('rtc'); // #21 vocabulary increment
  });

  it('addressable-led-strip has NO template on purpose (part gated on #22 → honest coverage omission)', () => {
    expect(WIRING_REGISTRY['addressable-led-strip']).toBeUndefined();
  });

  it('the three sensor categories share ONE template (many-to-one)', () => {
    expect(WIRING_REGISTRY['temperature-sensor']).toBe(WIRING_REGISTRY['temp-humidity-sensor']);
    expect(WIRING_REGISTRY['temperature-sensor']).toBe(WIRING_REGISTRY['humidity-sensor']);
  });

  it('excludes MCU (infrastructure) and resistor (support) — they are not peripherals', () => {
    expect(WIRING_REGISTRY['mcu']).toBeUndefined();
    expect(WIRING_REGISTRY['resistor']).toBeUndefined();
  });

  it('the LED template declares a resistor support part; the relay declares none', () => {
    expect(WIRING_REGISTRY['led']?.support?.map((s) => s.category)).toEqual(['resistor']);
    expect(WIRING_REGISTRY['relay']?.support ?? []).toEqual([]);
  });

  it('maps button and OLED to their templates (the M5-final archetypes)', () => {
    expect(WIRING_REGISTRY['pushbutton']?.kind).toBe('button');
    expect(WIRING_REGISTRY['oled-display']?.kind).toBe('oled');
    // the button declares a pull-up resistor support; the OLED declares none (it joins the bus via ctx)
    expect(WIRING_REGISTRY['pushbutton']?.support?.map((s) => s.category)).toEqual(['resistor']);
    expect(WIRING_REGISTRY['oled-display']?.support ?? []).toEqual([]);
  });
});

describe('wiring registry — migrated archetypes wire identically (regression)', () => {
  it('a sensor ties VCC/GND to the rails and DATA to an MCU GPIO', async () => {
    const req = applyRequirementsDefaults({ projectType: 'sensor-logger', ...ESP, functions: ['temperature'] });
    const { netlist } = await recommender.recommend(req, provider);
    const mcu = netlist.components.find((c) => c.kind === 'mcu')!;
    const sensor = netlist.components.find((c) => c.kind === 'sensor')!;
    expect(onNet(netByName(netlist, 'VCC'), sensor.ref, 'VCC')).toBe(true);
    expect(onNet(netByName(netlist, 'GND'), sensor.ref, 'GND')).toBe(true);
    const dataNet = netByName(netlist, `${sensor.ref}_DATA`)!;
    expect(onNet(dataNet, sensor.ref, 'DATA')).toBe(true);
    const mcuConn = dataNet.connections.find((c) => c.component === mcu.ref)!;
    expect(mcu.pins.find((p) => p.id === mcuConn.pin)?.role).toBe('GPIO');
  });

  it('an LED is driven THROUGH a series resistor (cathode→GND, never straight off a GPIO)', async () => {
    const req = applyRequirementsDefaults({ projectType: 'indicator-display', ...ESP, functions: ['display-led'] });
    const { netlist } = await recommender.recommend(req, provider);
    const mcu = netlist.components.find((c) => c.kind === 'mcu')!;
    const led = netlist.components.find((c) => c.kind === 'led')!;
    const resistor = netlist.components.find((c) => c.kind === 'resistor')!;
    expect(onNet(netByName(netlist, 'GND'), led.ref, 'K')).toBe(true);
    // DRIVE: GPIO → resistor.1 ; ANODE: resistor.2 → LED.A
    const drive = netByName(netlist, `${led.ref}_DRIVE`)!;
    const mcuConn = drive.connections.find((c) => c.component === mcu.ref)!;
    expect(mcu.pins.find((p) => p.id === mcuConn.pin)?.role).toBe('GPIO');
    expect(onNet(drive, resistor.ref, '1')).toBe(true);
    const anode = netByName(netlist, `${led.ref}_ANODE`)!;
    expect(onNet(anode, resistor.ref, '2')).toBe(true);
    expect(onNet(anode, led.ref, 'A')).toBe(true);
    // the anode is behind the resistor, NOT directly on the GPIO drive net
    expect(onNet(drive, led.ref, 'A')).toBe(false);
  });
});

describe('wiring registry — the relay archetype', () => {
  it('selects the relay MODULE and ties VCC/GND to the rails, IN to a GPIO', async () => {
    const { netlist } = await recommender.recommend(relayReq, provider);
    const mcu = netlist.components.find((c) => c.kind === 'mcu')!;
    const relay = netlist.components.find((c) => c.kind === 'relay')!;
    expect(relay.mpn).toBe('RELAY-1CH-3V3-MOD');
    expect(onNet(netByName(netlist, 'VCC'), relay.ref, 'VCC')).toBe(true);
    expect(onNet(netByName(netlist, 'GND'), relay.ref, 'GND')).toBe(true);
    const inNet = netByName(netlist, `${relay.ref}_IN`)!;
    expect(onNet(inNet, relay.ref, 'IN')).toBe(true);
    const mcuConn = inNet.connections.find((c) => c.component === mcu.ref)!;
    expect(mcu.pins.find((p) => p.id === mcuConn.pin)?.role).toBe('GPIO');
  });

  it('leaves the switched contacts (COM/NO/NC) as floating passive terminals', async () => {
    const { netlist } = await recommender.recommend(relayReq, provider);
    const relay = netlist.components.find((c) => c.kind === 'relay')!;
    for (const id of ['COM', 'NO', 'NC']) {
      expect(relay.pins.find((p) => p.id === id)?.role).toBe('passive');
      const referenced = netlist.nets.some((n) =>
        n.connections.some((c) => c.component === relay.ref && c.pin === id),
      );
      expect(referenced, `contact ${id} must float (not wired to the MCU)`).toBe(false);
    }
  });
});

describe('wiring registry — act-golden is job-fit + structurally valid (real oracle)', () => {
  it('exactly the 5 expected rules apply, all satisfied, zero violations, score 1.0', async () => {
    const { bom, netlist } = await recommender.recommend(relayReq, provider);

    // resolve the design's parts, then run the real rules engine over it (the oracle, not shape).
    const mpns = new Set<string>();
    bom.lines.forEach((l) => mpns.add(l.mpn));
    netlist.components.forEach((c) => {
      if (c.mpn !== undefined) mpns.add(c.mpn);
    });
    const parts = new Map<string, Part>();
    for (const mpn of mpns) {
      const part = await (provider as ComponentSearchProvider).getByMpn(mpn);
      if (part) parts.set(mpn, part);
    }
    const ctx = makeCheckContext({ requirements: relayReq, bom, netlist, parts });
    const results = runRules(ctx);
    const applicable = applicableRuleIds(ctx);
    const score = scoreScenario(results);

    expect(validateNetlist(netlist).valid).toBe(true);

    // applicable == exactly act-golden's expectRules (no LED/I²C rules drift in)
    const expected = [
      CHECK_PARTS_RESOLVABLE,
      CHECK_BOM_COMPLETENESS,
      CHECK_NETLIST_GRAPH,
      CHECK_JOB_FITNESS,
      CHECK_CONSTRAINT_SUPPLY_RAIL,
    ];
    expect([...applicable].sort()).toEqual([...expected].sort());

    // every expected rule satisfied (job-fitness: relay category present; supply-rail: 3.3 V == rail)
    // INTENT SHIFT (final operator review of PR #93): these archetype goldens are FAMILY-ONLY
    // (like every eval scenario), and part-specific supply evidence now requires exact controller
    // identity — so constraint-supply-rail is honestly UNKNOWN here rather than satisfied. The
    // eval suite still scores 9/9 (unknowns do not reduce the score); a substituted controller may
    // never prove compatibility, only expose a mismatch.
    const identityDependent = new Set([CHECK_CONSTRAINT_SUPPLY_RAIL]);
    for (const id of expected) {
      const status = results.find((r) => r.id === id)?.status;
      if (identityDependent.has(id)) {
        expect(status, `${id} is unknown without exact controller identity`).toBe('unknown');
      } else {
        expect(status, `${id} should be satisfied`).toBe('satisfied');
      }
    }
    expect(score.violated).toBe(0);
    expect(score.score).toBe(1);
  });
});

describe('wiring registry — the button archetype (active-low, explicit external pull-up)', () => {
  it('wires GPIO + button.term1 + pull-up.bottom on one signal net; pull-up.top→VCC, button.term2→GND', async () => {
    const { netlist } = await recommender.recommend(btnReq, provider);
    const mcu = netlist.components.find((c) => c.kind === 'mcu')!;
    const button = netlist.components.find((c) => c.kind === 'button')!;
    const resistor = netlist.components.find((c) => c.kind === 'resistor')!;
    expect(button.mpn).toBe('TS-1187A-B');
    // term2 to GND; pull-up top to VCC
    expect(onNet(netByName(netlist, 'GND'), button.ref, '2')).toBe(true);
    expect(onNet(netByName(netlist, 'VCC'), resistor.ref, '1')).toBe(true);
    // the signal node: GPIO + button.term1 + pull-up.bottom all on ONE net
    const sig = netByName(netlist, `${button.ref}_SIGNAL`)!;
    expect(onNet(sig, button.ref, '1')).toBe(true);
    expect(onNet(sig, resistor.ref, '2')).toBe(true);
    const mcuConn = sig.connections.find((c) => c.component === mcu.ref)!;
    expect(mcu.pins.find((p) => p.id === mcuConn.pin)?.role).toBe('GPIO');
  });

  it('btn-golden: exactly the 5 expected rules apply, all satisfied, score 1.0 (real oracle)', async () => {
    const { netlist, results, applicable, score } = await runOracle(btnReq);
    expect(validateNetlist(netlist).valid).toBe(true);
    const expected = [
      CHECK_PARTS_RESOLVABLE,
      CHECK_BOM_COMPLETENESS,
      CHECK_NETLIST_GRAPH,
      CHECK_JOB_FITNESS,
      CHECK_CONSTRAINT_SUPPLY_RAIL,
    ];
    expect([...applicable].sort()).toEqual([...expected].sort());
    // INTENT SHIFT (final operator review of PR #93): these archetype goldens are FAMILY-ONLY
    // (like every eval scenario), and part-specific supply evidence now requires exact controller
    // identity — so constraint-supply-rail is honestly UNKNOWN here rather than satisfied. The
    // eval suite still scores 9/9 (unknowns do not reduce the score); a substituted controller may
    // never prove compatibility, only expose a mismatch.
    const identityDependent = new Set([CHECK_CONSTRAINT_SUPPLY_RAIL]);
    for (const id of expected) {
      const status = results.find((r) => r.id === id)?.status;
      if (identityDependent.has(id)) {
        expect(status, `${id} is unknown without exact controller identity`).toBe('unknown');
      } else {
        expect(status, `${id} should be satisfied`).toBe('satisfied');
      }
    }
    expect(score.violated).toBe(0);
    expect(score.score).toBe(1);
  });
});

describe('wiring registry — the OLED archetype (I²C; meets the bus-infrastructure pass)', () => {
  it('puts the OLED SDA/SCL on the SAME bus net as the MCU master AND the pull-ups (no double-wire)', async () => {
    const { netlist } = await recommender.recommend(oledReq, provider);
    const mcu = netlist.components.find((c) => c.kind === 'mcu')!;
    const oled = netlist.components.find((c) => c.kind === 'oled')!;
    const resistors = netlist.components.filter((c) => c.kind === 'resistor');
    expect(oled.mpn).toBe('OLED-096-I2C');
    // VCC/GND to the rails
    expect(onNet(netByName(netlist, 'VCC'), oled.ref, 'VCC')).toBe(true);
    expect(onNet(netByName(netlist, 'GND'), oled.ref, 'GND')).toBe(true);

    // the SAME SDA net carries the MCU master, the OLED, and a pull-up (one shared bus line)
    const sda = netByName(netlist, 'I2C1_SDA')!;
    expect(onNet(sda, mcu.ref, 'SDA1')).toBe(true);
    expect(onNet(sda, oled.ref, 'SDA')).toBe(true);
    expect(resistors.some((r) => onNet(sda, r.ref, '2'))).toBe(true);
    const scl = netByName(netlist, 'I2C1_SCL')!;
    expect(onNet(scl, mcu.ref, 'SCL1')).toBe(true);
    expect(onNet(scl, oled.ref, 'SCL')).toBe(true);
    expect(resistors.some((r) => onNet(scl, r.ref, '2'))).toBe(true);

    // NO double-wire: the OLED's SDA/SCL each appear in EXACTLY one net (the bus), never a separate stub
    expect(netlist.nets.filter((n) => onNet(n, oled.ref, 'SDA')).map((n) => n.name)).toEqual(['I2C1_SDA']);
    expect(netlist.nets.filter((n) => onNet(n, oled.ref, 'SCL')).map((n) => n.name)).toEqual(['I2C1_SCL']);
  });

  it('oled-golden: pullup-present satisfied AND the OLED on the bus — 6 rules, score 1.0 (real oracle)', async () => {
    const { netlist, results, applicable, score } = await runOracle(oledReq);
    expect(validateNetlist(netlist).valid).toBe(true);
    const expected = [
      CHECK_PARTS_RESOLVABLE,
      CHECK_BOM_COMPLETENESS,
      CHECK_NETLIST_GRAPH,
      CHECK_JOB_FITNESS,
      CHECK_PULLUP_PRESENT,
      CHECK_CONSTRAINT_SUPPLY_RAIL,
    ];
    expect([...applicable].sort()).toEqual([...expected].sort());
    // INTENT SHIFT (final operator review of PR #93): these archetype goldens are FAMILY-ONLY
    // (like every eval scenario), and part-specific supply evidence now requires exact controller
    // identity — so constraint-supply-rail is honestly UNKNOWN here rather than satisfied. The
    // eval suite still scores 9/9 (unknowns do not reduce the score); a substituted controller may
    // never prove compatibility, only expose a mismatch.
    const identityDependent = new Set([CHECK_CONSTRAINT_SUPPLY_RAIL]);
    for (const id of expected) {
      const status = results.find((r) => r.id === id)?.status;
      if (identityDependent.has(id)) {
        expect(status, `${id} is unknown without exact controller identity`).toBe('unknown');
      } else {
        expect(status, `${id} should be satisfied`).toBe('satisfied');
      }
    }
    // pullup-present passing alone wouldn't prove the OLED is on the bus (its SDA/SCL could float and
    // still satisfy netlist-graph, §10) — so assert the OLED is actually wired onto the SDA line.
    const oledRef = netlist.components.find((c) => c.kind === 'oled')!.ref;
    expect(onNet(netByName(netlist, 'I2C1_SDA'), oledRef, 'SDA')).toBe(true);
    expect(score.violated).toBe(0);
    expect(score.score).toBe(1);
  });
});
