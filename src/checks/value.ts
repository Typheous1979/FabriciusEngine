// Value-based checks (M2 increment 3). Unlike the structural checks, these consult Part attributes,
// so they degrade to `unknown` exactly where the sparse catalog (ADR-0006) lacks the spec needed to
// decide. Grounding: the LED sizing rule is Ohm's law over Vf/If (SparkFun/Adafruit LED guides,
// manufacturer datasheets); the I²C pull-up rule is the universal "an I²C bus needs pull-ups to VCC"
// (Adafruit/SparkFun I²C guides). The human attaches the verified citation when either graduates into
// a judge rubric assertion; here they are mechanical rules.

import type { NetlistComponent } from '../shared/models/netlist';
import type { Part } from '../shared/models/part';
import { numericAttr, findAttribute } from './attr/attribute-access';
import { toAmps, toOhms } from './units';
import { mk } from './result';
import type { Check, CheckContext, CheckResult } from './types';

export const CHECK_LED_RESISTOR_VALUE = 'led-resistor-value';
export const CHECK_PULLUP_PRESENT = 'pullup-present';

/** The series resistor Part adjacent to an LED (sharing a net with one of its pins), if resolvable. */
function seriesResistorPart(led: NetlistComponent, ctx: CheckContext): Part | undefined {
  const adjacent = new Set<string>();
  for (const net of ctx.netlist.nets) {
    if (!net.connections.some((c) => c.component === led.ref)) continue;
    for (const c of net.connections) adjacent.add(c.component);
  }
  const resistor = ctx.netlist.components.find((c) => c.kind === 'resistor' && adjacent.has(c.ref));
  return resistor?.mpn !== undefined ? ctx.resolve(resistor.mpn) : undefined;
}

/** Every LED's series resistor is >= (V_rail - V_f) / I_f (Ohm's law). Unknown where data is absent. */
export const ledResistorValue: Check = (ctx): CheckResult => {
  const leds = ctx.netlist.components.filter((c) => c.kind === 'led');
  if (leds.length === 0) {
    return mk(CHECK_LED_RESISTOR_VALUE, 'satisfied', 'no LED in design');
  }
  // #22 multi-rail: Ohm's law needs the rail feeding the LED, but with no netlist rail identity that is
  // genuinely ambiguous once >1 rail is declared. Do NOT guess with the scalar — honest not-determined.
  // Rails absent/empty falls through to the scalar Ohm's law below (BYTE-IDENTICAL to pre-#22).
  const rails = ctx.requirements.supply.rails;
  if (rails && rails.length > 0) {
    return mk(
      CHECK_LED_RESISTOR_VALUE,
      'unknown',
      'multi-rail declared; the rail feeding the LED is not determinable without netlist rail identity — LED sizing deferred',
    );
  }
  const vRail = ctx.requirements.supply.railVolts;
  const details: string[] = [];
  let sawViolation = false;
  let sawUnknown = false;

  for (const led of leds) {
    const ledPart = led.mpn !== undefined ? ctx.resolve(led.mpn) : undefined;
    const resistor = seriesResistorPart(led, ctx);
    const vf = ledPart ? numericAttr(ledPart, 'forward_voltage') : undefined;
    const ifAttr = ledPart ? findAttribute(ledPart, 'forward_current') : undefined;
    const ifAmps =
      ifAttr && typeof ifAttr.value === 'number' ? toAmps(ifAttr.value, ifAttr.unit) : undefined;
    const rAttr = resistor ? findAttribute(resistor, 'resistance') : undefined;
    const rOhms = rAttr && typeof rAttr.value === 'number' ? toOhms(rAttr.value, rAttr.unit) : undefined;

    if (vRail === undefined || vRail <= 0 || vf === undefined || ifAmps === undefined || ifAmps <= 0 || rOhms === undefined) {
      sawUnknown = true;
      details.push(`${led.ref}: insufficient data (Vrail/Vf/If/R)`);
      continue;
    }
    const rMin = (vRail - vf) / ifAmps;
    if (rOhms + 1e-9 >= rMin) {
      details.push(`${led.ref}: R=${rOhms}Ω ≥ Rmin=${rMin.toFixed(1)}Ω`);
    } else {
      sawViolation = true;
      details.push(`${led.ref}: R=${rOhms}Ω < Rmin=${rMin.toFixed(1)}Ω`);
    }
  }

  const status = sawViolation ? 'violated' : sawUnknown ? 'unknown' : 'satisfied';
  return mk(CHECK_LED_RESISTOR_VALUE, status, details.join('; '));
};

/**
 * If the design declares an I²C bus (req.io.i2c > 0), the netlist must include a pull-up — modelled
 * as a resistor tied to a power-role net. No I²C declared -> the rule does not apply (satisfied).
 * Graph-decidable, so this never returns `unknown`.
 */
export const pullupPresent: Check = (ctx): CheckResult => {
  if (ctx.requirements.io.i2c <= 0) {
    return mk(CHECK_PULLUP_PRESENT, 'satisfied', 'no I²C bus declared; pull-up rule N/A');
  }
  const roleOf = (component: string, pin: string): string | undefined =>
    ctx.netlist.components.find((c) => c.ref === component)?.pins.find((p) => p.id === pin)?.role;
  const resistorRefs = new Set(
    ctx.netlist.components.filter((c) => c.kind === 'resistor').map((c) => c.ref),
  );
  const hasPullup = ctx.netlist.nets.some(
    (net) =>
      net.connections.some((c) => roleOf(c.component, c.pin) === 'power') &&
      net.connections.some((c) => resistorRefs.has(c.component)),
  );
  return hasPullup
    ? mk(CHECK_PULLUP_PRESENT, 'satisfied', 'I²C bus has a resistor tied to VCC (pull-up present)')
    : mk(CHECK_PULLUP_PRESENT, 'violated', 'I²C bus declared but no pull-up resistor to VCC found');
};
