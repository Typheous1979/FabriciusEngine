// M5 wiring registry (ADR-0014). Peripheral wiring is uniformly registry-driven (sensor/led/relay).
// These tests pin:
//  (a) the registry maps each peripheral category to the right template (and excludes MCU/resistor);
//  (b) the MIGRATED archetypes (sensor/led) wire identically to the pre-registry topology (regression);
//  (c) the relay MODULE wires correctly — VCC/GND to the rails, IN to a GPIO, contacts float as passive;
//  (d) act-golden's Requirements produce a job-fitness-satisfying, structurally-valid, supply-rail-
//      matching design — proven against the real oracle rules, not just shape.

import { describe, it, expect } from 'vitest';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { WIRING_REGISTRY } from '../src/modules/recommend/wiring';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import type { ComponentSearchProvider } from '../src/modules/search/component-search-provider';
import { applyRequirementsDefaults } from '../src/shared/models/requirements';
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

describe('wiring registry — category → template map', () => {
  it('maps each peripheral category to its template kind', () => {
    expect(WIRING_REGISTRY['temperature-sensor']?.kind).toBe('sensor');
    expect(WIRING_REGISTRY['temp-humidity-sensor']?.kind).toBe('sensor');
    expect(WIRING_REGISTRY['humidity-sensor']?.kind).toBe('sensor');
    expect(WIRING_REGISTRY['led']?.kind).toBe('led');
    expect(WIRING_REGISTRY['relay']?.kind).toBe('relay');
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
    for (const id of expected) {
      expect(results.find((r) => r.id === id)?.status, `${id} should be satisfied`).toBe('satisfied');
    }
    expect(score.violated).toBe(0);
    expect(score.score).toBe(1);
  });
});
