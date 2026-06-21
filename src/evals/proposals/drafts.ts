// Loop-drafted proposal CONTENT for the ratified archetypes (redesign increment 7). Output:
//   - RULE STATEMENTS: the plain-English text the operator ratifies once, with OPTIONAL citations
//     (audit metadata) on the few rules with a clean external grounding. `verified: false` always.
//   - per-archetype SCENARIOS, each carrying expectRules (the rules expected to apply to its
//     recommended artifact) — mechanical, no citation to verify.
//   - self-validated NEGATIVE CONTROLS.
// No cited rubrics (the judge is gone, ADR-0013). Nothing here is authoritative until the operator
// promotes it into the locked evals/.

import type { Recommender } from '../../modules/recommend/recommender';
import type { ComponentSearchProvider } from '../../modules/search/component-search-provider';
import { applyRequirementsDefaults, DEFAULT_IO } from '../../shared/models/requirements';
import type { Requirements, IoCounts } from '../../shared/models/requirements';
import type { Part } from '../../shared/models/part';
import type { BillOfMaterials } from '../../shared/models/bom';
import type { Netlist } from '../../shared/models/netlist';
import { makeCheckContext } from '../checks/context';
import { ALL_CHECKS, runChecks } from '../checks/registry';
import { applicableRuleIds } from '../checks/rule';
import { MUTATIONS, type GoodArtifact } from '../mutator/mutators';
import type { Citation, CitationSource } from './citation';
import type { ScenarioDraft, RuleStatementDraft, NegativeControlDraft, ProposalBundle } from './draft-types';

function cite(source: CitationSource, title: string, url: string, locator: string, claim: string): Citation {
  return { source, title, url, locator, claim, verified: false };
}

// The one-time human-review surface: every SCORED rule's plain-English statement. Citations are
// optional — present only for the rules with a clean, quantitative external grounding.
const RULE_STATEMENTS: RuleStatementDraft[] = [
  { id: 'parts-resolvable', statement: 'Every part named in the wiring and the parts list is a real part in the catalog.' },
  { id: 'bom-completeness', statement: 'Every part used in the wiring also appears in the parts list (quantity at least one).' },
  { id: 'netlist-graph', statement: 'The wiring is internally consistent: every wire connects to parts and pins that exist, and no power or ground pin is left unconnected.' },
  { id: 'job-fitness', statement: 'For each capability the user asked for (e.g. measure temperature), the parts list includes at least one part from a category that provides it. Support parts (resistors, caps, connectors) need not match anything.' },
  {
    id: 'led-series-resistor',
    statement: 'Every LED is wired through a series resistor — never straight to a control pin — so it cannot draw too much current.',
    citation: cite('sparkfun', 'Light-Emitting Diodes (LEDs)', 'https://learn.sparkfun.com/tutorials/light-emitting-diodes-leds', 'Limiting Current', 'An LED must be driven through a current-limiting resistor.'),
  },
  {
    id: 'led-resistor-value',
    statement: "When the LED's forward voltage and current are known, the chosen resistor is large enough to keep the LED within its safe current (Ohm's law).",
    citation: cite('sparkfun', 'Light-Emitting Diodes (LEDs)', 'https://learn.sparkfun.com/tutorials/light-emitting-diodes-leds', 'Limiting Current — Calculating the resistor value', 'R = (Vsupply − Vf) / If; e.g. (5V − 2V) / 0.02A = 150Ω.'),
  },
  {
    id: 'pullup-present',
    statement: 'When the design uses an I²C bus, that bus has pull-up resistors to the supply (without them the bus floats and will not work).',
    citation: cite('sparkfun', 'I2C', 'https://learn.sparkfun.com/tutorials/i2c', 'Pull-up Resistors', 'SDA and SCL each require a pull-up to VCC (commonly 4.7K).'),
  },
  {
    id: 'constraint-supply-rail',
    statement: "When a part lists a supply voltage, it matches the project's power rail (e.g. a 5V-only part is not placed on a 3.3V rail).",
    citation: cite('datasheet', 'ESP32-WROOM-32 Datasheet (Espressif)', 'https://www.espressif.com/sites/default/files/documentation/esp32-wroom-32_datasheet_en.pdf', 'Recommended Operating Conditions', 'VDD 3.0–3.6V, typical 3.3V.'),
  },
  { id: 'constraint-through-hole', statement: 'If the user required through-hole parts only, every part with a known package type is through-hole (not surface-mount).' },
  { id: 'constraint-max-current', statement: 'If the user set a maximum current and every part lists its current draw, the total stays under the limit.' },
  { id: 'constraint-battery', statement: 'If the project is meant to run on battery, the stated power source does not contradict that (e.g. it is not marked USB or wall-powered).' },
];

export function buildRuleStatements(): RuleStatementDraft[] {
  return RULE_STATEMENTS;
}

type ScenarioInput = Omit<Partial<Requirements>, 'io'> & { io?: Partial<IoCounts> };

function scenario(id: string, archetype: string, input: ScenarioInput, smoke = false): ScenarioDraft {
  const { io, ...rest } = input;
  const requirements = applyRequirementsDefaults({ ...rest, ...(io ? { io: { ...DEFAULT_IO, ...io } } : {}) });
  const draft: ScenarioDraft = { id, archetype, requirements };
  if (smoke) draft.smoke = true;
  return draft;
}

interface ArchetypeSpec {
  archetype: string;
  golden: ScenarioDraft;
  heldOut?: ScenarioDraft;
}

const SPECS: ArchetypeSpec[] = [
  {
    archetype: 'sensor-logger',
    golden: scenario('sl-golden', 'sensor-logger', { projectType: 'sensor-logger', mcu: { family: 'esp32' }, supply: { railVolts: 3.3, source: 'usb' }, functions: ['temperature', 'humidity'] }, true),
    heldOut: scenario('sl-heldout', 'sensor-logger', { projectType: 'sensor-logger', mcu: { family: 'esp32' }, supply: { railVolts: 3.3, source: 'usb' }, functions: ['temperature'] }),
  },
  {
    archetype: 'gpio-indicator',
    golden: scenario('gi-golden', 'gpio-indicator', { projectType: 'indicator-display', mcu: { family: 'esp32' }, supply: { railVolts: 3.3, source: 'usb' }, functions: ['display-led'] }, true),
    heldOut: scenario('gi-heldout', 'gpio-indicator', { projectType: 'indicator-display', mcu: { family: 'esp32' }, supply: { railVolts: 3.3, source: 'usb' }, functions: ['display-led'], io: { digitalOut: 1 } }),
  },
  {
    archetype: 'i2c-oled',
    golden: scenario('oled-golden', 'i2c-oled', { projectType: 'indicator-display', mcu: { family: 'esp32' }, supply: { railVolts: 3.3, source: 'usb' }, functions: ['display-oled'], io: { i2c: 1 } }, true),
  },
  {
    archetype: 'button-input',
    golden: scenario('btn-golden', 'button-input', { projectType: 'other', mcu: { family: 'esp32' }, supply: { railVolts: 3.3, source: 'usb' }, functions: ['button'], io: { digitalIn: 1 } }, true),
  },
  {
    archetype: 'actuator-control',
    golden: scenario('act-golden', 'actuator-control', { projectType: 'actuator-control', mcu: { family: 'esp32' }, supply: { railVolts: 3.3, source: 'usb' }, functions: ['relay'], io: { digitalOut: 1 } }),
  },
  {
    archetype: 'battery-sensor',
    golden: scenario('batt-golden', 'battery-sensor', { projectType: 'sensor-logger', mcu: { family: 'esp32' }, supply: { railVolts: 3.3, source: 'battery' }, functions: ['temperature'], constraints: [{ kind: 'battery-powered', value: true }] }),
  },
];

async function resolveParts(provider: ComponentSearchProvider, bom: BillOfMaterials, netlist: Netlist): Promise<Map<string, Part>> {
  const mpns = new Set<string>();
  bom.lines.forEach((l) => mpns.add(l.mpn));
  netlist.components.forEach((c) => {
    if (c.mpn !== undefined) mpns.add(c.mpn);
  });
  const map = new Map<string, Part>();
  for (const mpn of mpns) {
    const part = await provider.getByMpn(mpn);
    if (part) map.set(mpn, part);
  }
  return map;
}

/** Attach expectRules = the rules applicable to this scenario's recommended artifact. */
async function withExpectRules(scn: ScenarioDraft, recommender: Recommender, provider: ComponentSearchProvider): Promise<ScenarioDraft> {
  const { bom, netlist } = await recommender.recommend(scn.requirements, provider);
  const parts = await resolveParts(provider, bom, netlist);
  const ctx = makeCheckContext({ requirements: scn.requirements, bom, netlist, parts });
  return { ...scn, expectRules: applicableRuleIds(ctx) };
}

/** Keep ONLY mutations that CAUSE their target check to flip satisfied->violated (the mutation must be
 * what breaks it — skip when the good baseline already violates the target, e.g. an archetype the
 * recommender cannot yet satisfy, where the mutation would be a misleading no-op control). */
async function selfValidatedControls(good: GoodArtifact, provider: ComponentSearchProvider): Promise<NegativeControlDraft[]> {
  const goodParts = await resolveParts(provider, good.bom, good.netlist);
  const goodCtx = makeCheckContext({ requirements: good.requirements, bom: good.bom, netlist: good.netlist, parts: goodParts });
  const goodResults = runChecks(ALL_CHECKS, goodCtx);
  const baselineStatus = (id: string): string | undefined => goodResults.find((r) => r.id === id)?.status;

  const out: NegativeControlDraft[] = [];
  for (const mutation of MUTATIONS) {
    if (baselineStatus(mutation.targetCheckId) === 'violated') {
      continue; // baseline already fails this check -> the mutation isn't what causes it
    }
    const item = mutation.mutate(good);
    const parts = await resolveParts(provider, item.bom, item.netlist);
    const ctx = makeCheckContext({ requirements: item.requirements, bom: item.bom, netlist: item.netlist, parts });
    const status = runChecks(ALL_CHECKS, ctx).find((r) => r.id === mutation.targetCheckId)?.status;
    if (status === 'violated') {
      out.push({
        id: item.id,
        label: 'bad',
        mutationOf: good.id,
        targetCheckId: mutation.targetCheckId,
        requirements: item.requirements,
        bom: item.bom,
        netlist: item.netlist,
      });
    }
  }
  return out;
}

export async function buildProposalBundles(recommender: Recommender, provider: ComponentSearchProvider): Promise<ProposalBundle[]> {
  const bundles: ProposalBundle[] = [];
  for (const spec of SPECS) {
    const scenarios: ScenarioDraft[] = [await withExpectRules(spec.golden, recommender, provider)];
    if (spec.heldOut) {
      scenarios.push(await withExpectRules(spec.heldOut, recommender, provider));
    }
    const { bom, netlist } = await recommender.recommend(spec.golden.requirements, provider);
    const good: GoodArtifact = { id: spec.golden.id, requirements: spec.golden.requirements, bom, netlist };
    bundles.push({ archetype: spec.archetype, scenarios, negativeControls: await selfValidatedControls(good, provider) });
  }
  return bundles;
}
