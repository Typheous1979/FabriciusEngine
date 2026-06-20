// The loop-drafted proposal CONTENT for the ratified archetypes (plan §4). Each bundle carries
// scenarios (frozen Requirements), a rubric whose every assertion is citation-grounded, and
// self-validated negative controls (only mutations that actually trip their target check are kept).
//
// IMPORTANT: the citations below are loop DRAFTS (verified: false). They point at specific, stable
// reference pages + an extractable claim so a non-EE human can verify them by READING. Nothing here is
// authoritative until a human verifies each citation and promotes the item into the locked evals/.

import type { Recommender } from '../../modules/recommend/recommender';
import type { ComponentSearchProvider } from '../../modules/search/component-search-provider';
import { applyRequirementsDefaults, DEFAULT_IO } from '../../shared/models/requirements';
import type { Requirements, IoCounts } from '../../shared/models/requirements';
import { makeCheckContext } from '../checks/context';
import { ALL_CHECKS, runChecks } from '../checks/registry';
import type { Part } from '../../shared/models/part';
import { MUTATIONS, type GoodArtifact } from '../mutator/mutators';
import type { Citation, CitationSource } from './citation';
import type {
  ScenarioDraft,
  RubricAssertionDraft,
  NegativeControlDraft,
  ProposalBundle,
} from './draft-types';

function cite(source: CitationSource, title: string, url: string, locator: string, claim: string): Citation {
  return { source, title, url, locator, claim, verified: false };
}

// Allow a PARTIAL io in scenario drafts (e.g. just `{ i2c: 1 }`); merge it onto DEFAULT_IO.
type ScenarioInput = Omit<Partial<Requirements>, 'io'> & { io?: Partial<IoCounts> };

function scenario(id: string, archetype: string, input: ScenarioInput, smoke = false): ScenarioDraft {
  const { io, ...rest } = input;
  const requirements = applyRequirementsDefaults({
    ...rest,
    ...(io ? { io: { ...DEFAULT_IO, ...io } } : {}),
  });
  const draft: ScenarioDraft = { id, archetype, requirements };
  if (smoke) draft.smoke = true;
  return draft;
}

// Each archetype: a golden scenario (+ optional held-out), a citation-grounded rubric, and the
// requirements used to recommend a good artifact the mutator will break into negative controls.
interface ArchetypeSpec {
  archetype: string;
  golden: ScenarioDraft;
  heldOut?: ScenarioDraft;
  assertions: RubricAssertionDraft[];
}

const SPECS: ArchetypeSpec[] = [
  {
    archetype: 'sensor-logger',
    golden: scenario('sl-golden', 'sensor-logger', { projectType: 'sensor-logger', mcu: { family: 'esp32' }, supply: { railVolts: 3.3, source: 'usb' }, functions: ['temperature', 'humidity'] }, true),
    heldOut: scenario('sl-heldout', 'sensor-logger', { projectType: 'sensor-logger', mcu: { family: 'esp32' }, supply: { railVolts: 3.3, source: 'usb' }, functions: ['temperature'] }),
    assertions: [
      { id: 'sl-a1', statement: 'Is a DHT22 an appropriate temperature & humidity sensor for a 3.3V data-logging project?', citation: cite('adafruit', 'DHT11, DHT22 and AM2302 Sensors', 'https://learn.adafruit.com/dht', 'Overview', 'DHT22/AM2302 senses temperature & humidity and operates at 3–5V — suited to ambient logging.') },
      { id: 'sl-a2', statement: 'Does the DHT data line include a ~10K pull-up resistor to VCC?', citation: cite('adafruit', 'DHT11, DHT22 and AM2302 Sensors', 'https://learn.adafruit.com/dht', 'Connecting to your DHTxx sensor', 'Place a 10K resistor from the DATA pin to VCC as a pull-up.') },
      { id: 'sl-a3', statement: 'Is the ESP32 supply consistent with its 3.3V operating voltage?', citation: cite('datasheet', 'ESP32-WROOM-32 Datasheet (Espressif)', 'https://www.espressif.com/sites/default/files/documentation/esp32-wroom-32_datasheet_en.pdf', 'Recommended Operating Conditions', 'VDD 3.0–3.6V, typical 3.3V.') },
    ],
  },
  {
    archetype: 'gpio-indicator',
    golden: scenario('gi-golden', 'gpio-indicator', { projectType: 'indicator-display', mcu: { family: 'esp32' }, supply: { railVolts: 3.3, source: 'usb' }, functions: ['display-led'] }, true),
    heldOut: scenario('gi-heldout', 'gpio-indicator', { projectType: 'indicator-display', mcu: { family: 'esp32' }, supply: { railVolts: 3.3, source: 'usb' }, functions: ['display-led'], io: { digitalOut: 1 } }),
    assertions: [
      { id: 'gi-a1', statement: 'Is each LED driven through a current-limiting resistor sized by Ohm’s law?', citation: cite('sparkfun', 'Light-Emitting Diodes (LEDs)', 'https://learn.sparkfun.com/tutorials/light-emitting-diodes-leds', 'Limiting Current — Calculating the resistor value', 'R = (Vsupply − Vf) / If; e.g. (5V − 2V) / 0.02A = 150Ω.') },
      { id: 'gi-a2', statement: 'Is the chosen LED forward voltage consistent with a standard 5mm red LED at 20mA?', citation: cite('datasheet', 'Kingbright WP7113ID Datasheet', 'https://www.kingbright.com/attachments/file/psearch/000/00/00/WP7113ID(Ver.14B).pdf', 'Electrical / Optical Characteristics (Ta=25°C)', 'VF typ 2.0V (max 2.5V) at IF = 20mA.') },
    ],
  },
  {
    archetype: 'i2c-oled',
    golden: scenario('oled-golden', 'i2c-oled', { projectType: 'indicator-display', mcu: { family: 'esp32' }, supply: { railVolts: 3.3, source: 'usb' }, functions: ['display-oled'], io: { i2c: 1 } }, true),
    assertions: [
      { id: 'oled-a1', statement: 'Does the I²C bus include pull-up resistors to VCC on SDA and SCL?', citation: cite('sparkfun', 'I2C', 'https://learn.sparkfun.com/tutorials/i2c', 'Pull-up Resistors', 'SDA and SCL each require a pull-up to VCC, commonly 4.7K.') },
      { id: 'oled-a2', statement: 'Is an SSD1306 128x64 OLED an appropriate beginner I²C display?', citation: cite('adafruit', 'Monochrome OLED Breakouts', 'https://learn.adafruit.com/monochrome-oled-breakouts', 'Overview', 'SSD1306-based 128x64 monochrome OLED, I²C interface, 3.3–5V logic.') },
    ],
  },
  {
    archetype: 'button-input',
    golden: scenario('btn-golden', 'button-input', { projectType: 'other', mcu: { family: 'esp32' }, supply: { railVolts: 3.3, source: 'usb' }, functions: ['button'], io: { digitalIn: 1 } }, true),
    assertions: [
      { id: 'btn-a1', statement: 'Does the button input use a pull-up (or pull-down) so the pin is never floating?', citation: cite('arduino', 'Input Pull-up Serial', 'https://docs.arduino.cc/built-in-examples/digital/InputPullupSerial/', 'Example description', 'Use INPUT_PULLUP (or an external pull-up) so an open switch reads a defined level.') },
      { id: 'btn-a2', statement: 'Is the external pull-up value reasonable (~10K) for a digital button?', citation: cite('sparkfun', 'Pull-up Resistors', 'https://learn.sparkfun.com/tutorials/pull-up-resistors', 'Example: Digital Sensor', '10kΩ is a common pull-up value for a digital input / button.') },
    ],
  },
  {
    archetype: 'actuator-control',
    golden: scenario('act-golden', 'actuator-control', { projectType: 'actuator-control', mcu: { family: 'esp32' }, supply: { railVolts: 3.3, source: 'usb' }, functions: ['relay'], io: { digitalOut: 1 } }),
    assertions: [
      { id: 'act-a1', statement: 'Is the relay coil driven through a transistor/driver rather than directly from a GPIO?', citation: cite('sparkfun', 'Transistors', 'https://learn.sparkfun.com/tutorials/transistors', 'Applications I: Switches', 'Use a transistor as a switch to drive loads beyond a GPIO’s current limit.') },
      { id: 'act-a2', statement: 'Is there a flyback diode across the relay coil to clamp the switch-off spike?', citation: cite('sparkfun', 'Diodes', 'https://learn.sparkfun.com/tutorials/diodes', 'Flyback Diodes', 'Place a flyback diode across an inductive load (relay coil) to clamp the turn-off voltage spike.') },
    ],
  },
  {
    archetype: 'battery-sensor',
    golden: scenario('batt-golden', 'battery-sensor', { projectType: 'sensor-logger', mcu: { family: 'esp32' }, supply: { railVolts: 3.3, source: 'battery' }, functions: ['temperature'], constraints: [{ kind: 'battery-powered', value: true }] }),
    assertions: [
      { id: 'batt-a1', statement: 'Is a 3.3V rail from a single Li-ion/LiPo cell regulated (3.7V nominal → 3.3V)?', citation: cite('sparkfun', 'Battery Technologies', 'https://learn.sparkfun.com/tutorials/battery-technologies', 'Lithium Polymer', 'A single LiPo cell is ~3.7V nominal (4.2V full charge); regulate down to 3.3V for 3.3V logic.') },
      { id: 'batt-a2', statement: 'Does the design rely on a low-power/deep-sleep mode appropriate for battery operation?', citation: cite('adafruit', 'Adafruit HUZZAH32 ESP32 Feather', 'https://learn.adafruit.com/adafruit-huzzah32-esp32-feather', 'Power Management', 'The ESP32 supports deep-sleep for low-average-current battery operation.') },
    ],
  },
];

async function resolveParts(provider: ComponentSearchProvider, good: GoodArtifact): Promise<Map<string, Part>> {
  const mpns = new Set<string>();
  good.bom.lines.forEach((l) => mpns.add(l.mpn));
  good.netlist.components.forEach((c) => {
    if (c.mpn !== undefined) mpns.add(c.mpn);
  });
  const map = new Map<string, Part>();
  for (const mpn of mpns) {
    const part = await provider.getByMpn(mpn);
    if (part) map.set(mpn, part);
  }
  return map;
}

/** Keep ONLY mutations whose target check actually flips to violated for this good artifact. */
async function selfValidatedControls(
  good: GoodArtifact,
  provider: ComponentSearchProvider,
): Promise<NegativeControlDraft[]> {
  const out: NegativeControlDraft[] = [];
  for (const mutation of MUTATIONS) {
    const item = mutation.mutate(good);
    const parts = await resolveParts(provider, { id: item.id, requirements: item.requirements, bom: item.bom, netlist: item.netlist });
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

export async function buildProposalBundles(
  recommender: Recommender,
  provider: ComponentSearchProvider,
): Promise<ProposalBundle[]> {
  const bundles: ProposalBundle[] = [];
  for (const spec of SPECS) {
    const { bom, netlist } = await recommender.recommend(spec.golden.requirements, provider);
    const good: GoodArtifact = { id: spec.golden.id, requirements: spec.golden.requirements, bom, netlist };
    bundles.push({
      archetype: spec.archetype,
      scenarios: spec.heldOut ? [spec.golden, spec.heldOut] : [spec.golden],
      rubrics: [{ scenarioId: spec.golden.id, assertions: spec.assertions }],
      negativeControls: await selfValidatedControls(good, provider),
    });
  }
  return bundles;
}
