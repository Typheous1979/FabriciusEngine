// The 4 ALWAYS-DECIDABLE structural checks (M2 increment 2). Pure rules over the artifact graph and
// the resolved-parts snapshot; each returns satisfied | violated and never `unknown` (structural
// truths are always decidable). Three promote assertions formerly inlined in tests/recommend.test.ts
// (parts-resolvable, bom-completeness, netlist-graph) into reusable, registry-backed checks; the
// fourth, led-series-resistor, is the canonical topology rule whose negative control (a missing
// current-limiting resistor) the M2 calibration set will exercise.

import type { PinRole, Netlist } from '../shared/models/netlist';
import type { Check, CheckResult, CheckStatus } from './types';

export const CHECK_PARTS_RESOLVABLE = 'parts-resolvable';
export const CHECK_BOM_COMPLETENESS = 'bom-completeness';
export const CHECK_NETLIST_GRAPH = 'netlist-graph';
export const CHECK_LED_SERIES_RESISTOR = 'led-series-resistor';

function mk(id: string, status: CheckStatus, detail: string): CheckResult {
  return { id, status, detail };
}

/** Index component.ref -> (pin.id -> role); also the authority on whether a (ref, pin) exists. */
function pinRoleIndex(netlist: Netlist): Map<string, Map<string, PinRole>> {
  const idx = new Map<string, Map<string, PinRole>>();
  for (const c of netlist.components) {
    const pins = new Map<string, PinRole>();
    for (const p of c.pins) {
      pins.set(p.id, p.role);
    }
    idx.set(c.ref, pins);
  }
  return idx;
}

/** Every mpn referenced by the BOM or the netlist resolves in the catalog snapshot. */
export const partsResolvable: Check = (ctx): CheckResult => {
  const mpns = new Set<string>();
  ctx.bom.lines.forEach((l) => mpns.add(l.mpn));
  ctx.netlist.components.forEach((c) => {
    if (c.mpn !== undefined) mpns.add(c.mpn);
  });
  const unresolved = [...mpns].filter((m) => ctx.resolve(m) === undefined);
  return unresolved.length === 0
    ? mk(CHECK_PARTS_RESOLVABLE, 'satisfied', `all ${mpns.size} referenced part(s) resolve`)
    : mk(CHECK_PARTS_RESOLVABLE, 'violated', `unresolved mpn(s): ${unresolved.join(', ')}`);
};

/** Every netlist component carrying an mpn appears in the BOM with quantity >= 1. */
export const bomCompleteness: Check = (ctx): CheckResult => {
  const bomMpns = new Set(ctx.bom.lines.filter((l) => l.quantity >= 1).map((l) => l.mpn));
  const missing = ctx.netlist.components
    .filter((c) => c.mpn !== undefined && !bomMpns.has(c.mpn))
    .map((c) => `${c.ref}(${c.mpn ?? '?'})`);
  return missing.length === 0
    ? mk(CHECK_BOM_COMPLETENESS, 'satisfied', 'every netlist part is in the BOM')
    : mk(CHECK_BOM_COMPLETENESS, 'violated', `netlist part(s) missing from BOM: ${missing.join(', ')}`);
};

/** No dangling component/pin references, and no floating power/GND pin. */
export const netlistGraph: Check = (ctx): CheckResult => {
  const idx = pinRoleIndex(ctx.netlist);
  const problems: string[] = [];
  const connected = new Set<string>(); // "ref\u0000pinId"

  for (const net of ctx.netlist.nets) {
    for (const conn of net.connections) {
      const pins = idx.get(conn.component);
      if (!pins) {
        problems.push(`net ${net.name}: missing component ${conn.component}`);
        continue;
      }
      if (!pins.has(conn.pin)) {
        problems.push(`net ${net.name}: missing pin ${conn.component}.${conn.pin}`);
        continue;
      }
      // \u0000 delimiter: a deliberate NUL-byte key separator. Edit ONLY via a tool-generated escape (see NOTES/consulting-log.md) -- typing \u0000 directly is converted to a raw NUL by the harness and silently re-binaries this file.
      connected.add(`${conn.component}\u0000${conn.pin}`);
    }
  }

  // Power/GND short: a net carrying both a power-role pin and a GND-role pin shorts the supply to ground
  // (the floating-pin check below only verifies connectedness, not that the net's role is compatible).
  for (const net of ctx.netlist.nets) {
    const powerPins: string[] = [];
    const gndPins: string[] = [];
    for (const conn of net.connections) {
      const role = idx.get(conn.component)?.get(conn.pin);
      if (role === 'power') powerPins.push(`${conn.component}.${conn.pin}`);
      else if (role === 'GND') gndPins.push(`${conn.component}.${conn.pin}`);
    }
    if (powerPins.length > 0 && gndPins.length > 0) {
      problems.push(`power/GND short on net ${net.name}: ${powerPins[0]} (power) <-> ${gndPins[0]} (GND)`);
    }
  }

  // Fail-closed power-safety reconciliation (#22): a power pin the recommender deliberately left
  // unconnected is recorded in ctx.withheldPowerPins; its floating-pin finding is suppressed. Only the
  // EXACT (component, pin) is exempt — any other floating power/GND pin still fails (binding condition 6).
  const withheldPins = ctx.withheldPowerPins ?? [];
  for (const c of ctx.netlist.components) {
    for (const p of c.pins) {
      // \u0000 delimiter: a deliberate NUL-byte key separator. Edit ONLY via a tool-generated escape (see NOTES/consulting-log.md) -- typing \u0000 directly is converted to a raw NUL by the harness and silently re-binaries this file.
      if ((p.role === 'power' || p.role === 'GND') && !connected.has(`${c.ref}\u0000${p.id}`)) {
        if (withheldPins.some((w) => w.component === c.ref && w.pin === p.id)) continue;
        problems.push(`floating ${p.role} pin ${c.ref}.${p.id}`);
      }
    }
  }

  return problems.length === 0
    ? mk(CHECK_NETLIST_GRAPH, 'satisfied', 'no dangling refs; no floating power/GND pin; no power/GND short')
    : mk(CHECK_NETLIST_GRAPH, 'violated', problems.join('; '));
};

/**
 * Every LED is driven through a series resistor, never straight off a GPIO. Pin-name-agnostic: a
 * properly-protected LED never shares a net with a GPIO pin (the resistor sits between them), so an
 * LED pin co-located on a net with a GPIO pin is the missing-resistor failure. No LED -> satisfied.
 */
export const ledSeriesResistor: Check = (ctx): CheckResult => {
  const ledRefs = new Set(ctx.netlist.components.filter((c) => c.kind === 'led').map((c) => c.ref));
  if (ledRefs.size === 0) {
    return mk(CHECK_LED_SERIES_RESISTOR, 'satisfied', 'no LED in design');
  }
  const idx = pinRoleIndex(ctx.netlist);
  const offenders: string[] = [];

  for (const net of ctx.netlist.nets) {
    let hasGpio = false;
    const ledPins: string[] = [];
    for (const conn of net.connections) {
      if (idx.get(conn.component)?.get(conn.pin) === 'GPIO') hasGpio = true;
      if (ledRefs.has(conn.component)) ledPins.push(`${conn.component}.${conn.pin}`);
    }
    if (hasGpio && ledPins.length > 0) {
      offenders.push(...ledPins.map((p) => `${p} (net ${net.name})`));
    }
  }

  return offenders.length === 0
    ? mk(CHECK_LED_SERIES_RESISTOR, 'satisfied', 'every LED is driven through a series resistor')
    : mk(CHECK_LED_SERIES_RESISTOR, 'violated', `LED driven directly from GPIO: ${offenders.join(', ')}`);
};
