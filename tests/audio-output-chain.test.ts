// Audio-output hardware (#68/#85 slice 2 — the first catalog-backed controller→amplifier→speaker
// path). RED-FIRST locks for the operator brief:
//   - exact manufacturer + part-number resolution of the researched pair (TI TPA711 amplifier,
//     Same Sky CDS-25148-L100 speaker — datasheet-verified fixtures);
//   - ONE satisfied simple-tone path with the exact BOM and connections (signal → amp IN, amp
//     outputs → speaker terminals, amp power/ground on the verified rail);
//   - the violated classes: amplifier supply mismatch, unsupported speaker impedance, an
//     output-power condition exceeding the speaker's rating;
//   - the unknown classes: missing speaker power evidence, missing signal/output paths, an
//     unmodeled controller tone output, generic (attribute-less) parts;
//   - a speaker is NEVER driven directly from an MCU pin;
//   - music/audio-clip requests are never claimed fulfilled — the tone-only capability boundary is
//     explicit, and loudness/fidelity/current/battery-life are never claimed checked;
//   - legacy shapes (no audio tags) carry NO audioChain key and render byte-identically.
// Fixtures only; network-free; three-valued fail-closed like the power chain (ADR-0013).

import { describe, it, expect } from 'vitest';
import { TrivialRecommender, resolveAudioSupport } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import type { ComponentSearchProvider } from '../src/modules/search/component-search-provider';
import { normalizeAttributeValue } from '../src/modules/search/normalize';
import { applyRequirementsDefaults, DEFAULT_IO } from '../src/shared/models';
import type { Part } from '../src/shared/models';
import { partCategoryOf } from '../src/shared/models/part-category';
import {
  assessAudioChain,
  audioChainEngaged,
  ampAudioPath,
  speakerAudioData,
  controllerToneCapability,
} from '../src/checks/audio-chain';
import { designPresentationModel } from '../src/presentation/presentation-model';
import { renderArtifactText } from '../src/presentation/render-text';
import { AUDIO_CAPABILITY_NOTE, AUDIO_NOT_CHECKED_NOTE } from '../src/presentation/honesty';
import type { Netlist } from '../src/shared/models/netlist';

const recommender = new TrivialRecommender();
const fixtures = new FixtureComponentSearchProvider();

const attr = (key: string, rawValue: string) => {
  const norm = normalizeAttributeValue(rawValue);
  return { key, label: key, rawValue, value: norm.value, unit: norm.unit, displayValue: rawValue };
};

/** A test part in a mapped audio category, with exactly the given audio attributes. */
const testPart = (
  mpn: string,
  category: 'Speakers' | 'Audio Amplifiers',
  attrs: ReturnType<typeof attr>[],
  manufacturer = 'Test',
): Part => ({
  mpn,
  manufacturer,
  description: `synthetic ${category} test part`,
  category,
  provider: 'test',
  providerPartId: `fx-test-${mpn}`,
  attributes: attrs,
});

/** Override audio/support categories on top of the real fixture catalog. */
const withAudioCatalog = (overrides: {
  speaker?: Part[];
  amplifier?: Part[];
  capacitor?: Part[];
  resistor?: Part[];
}): ComponentSearchProvider => ({
  search: (q) => fixtures.search(q),
  getByMpn: async (m) => {
    for (const p of [...(overrides.speaker ?? []), ...(overrides.amplifier ?? [])]) {
      if (p.mpn === m) return p;
    }
    return fixtures.getByMpn(m);
  },
  resolveExact: (n) => fixtures.resolveExact(n),
  searchByCategory: async (cat) => {
    if (cat === 'speaker' && overrides.speaker !== undefined) return overrides.speaker;
    if (cat === 'audio-amplifier' && overrides.amplifier !== undefined) return overrides.amplifier;
    if (cat === 'capacitor' && overrides.capacitor !== undefined) return overrides.capacitor;
    if (cat === 'resistor' && overrides.resistor !== undefined) return overrides.resistor;
    return fixtures.searchByCategory(cat);
  },
});

/** The application support-network attribute set (the consultant correction: the selected BTL
 *  topology's REQUIRED network, mirroring the TPA711 modeling convention). */
const supportNetworkAttrs = () => [
  attr('audio_input_resistor', '10 kOhms'),
  attr('audio_feedback_resistor', '47 kOhms'),
  attr('audio_input_coupling_cap', '0.47 µF'),
  attr('audio_bypass_path', 'BYPASS'),
  attr('audio_bypass_cap', '2.2 µF'),
  attr('audio_supply_decoupling_cap', '0.1 µF'),
  attr('audio_bulk_decoupling_cap', '10 µF'),
  attr('audio_mode_path', 'SE/BTL'),
  attr('audio_mode_state', 'GND'),
  attr('audio_mode_state_meaning', 'BTL mode'),
  attr('audio_shutdown_path', 'SHUTDOWN'),
  attr('audio_shutdown_state', 'GND'),
  attr('audio_shutdown_state_meaning', 'amplifier enabled'),
  attr('audio_support_evidence', 'synthetic application-circuit citation'),
];

/** The ELECTRICAL amplifier path only — a bare IC with no modeled application network. */
const supportlessAmpAttrs = () => [
  attr('audio_supply_min', '2.5 V'),
  attr('audio_supply_max', '5.5 V'),
  attr('audio_load_min', '8 Ohms'),
  attr('audio_load_max', '64 Ohms'),
  attr('audio_input_path', 'IN'),
  attr('audio_output_pos', 'VO+'),
  attr('audio_output_neg', 'VO-'),
  attr('audio_power_path', 'VDD'),
  attr('audio_ground_path', 'GND'),
  attr('audio_output_power', '0.25 W'),
  attr('audio_output_power_supply', '3.3 V'),
  attr('audio_output_power_load', '8 Ohms'),
  attr('audio_path_evidence', 'synthetic datasheet citation'),
];

/** The full, valid amplifier attribute set (mirrors the TPA711 modeling convention). */
const fullAmpAttrs = () => [...supportlessAmpAttrs(), ...supportNetworkAttrs()];

/** The full, valid speaker attribute set (mirrors the CDS-25148-L100 modeling convention). */
const fullSpeakerAttrs = () => [
  attr('impedance', '8 Ohms'),
  attr('audio_rated_power', '1.5 W'),
  attr('audio_terminal_pos', '+'),
  attr('audio_terminal_neg', '-'),
  attr('audio_path_evidence', 'synthetic datasheet citation'),
];

// The ESP32 simple-tone request on a legacy USB shape (power chain not engaged → rail taken as
// declared; the battery-chain composition is locked separately below and in the browser test).
const TONE_REQ = applyRequirementsDefaults({
  projectType: 'audio',
  mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
  supply: { railVolts: 3.3, source: 'usb' },
  functions: ['speaker', 'audio-amplifier'],
  io: { ...DEFAULT_IO, pwmOut: 1 },
});

const netsOf = (netlist: Netlist, ref: string) =>
  netlist.nets.filter((n) => n.connections.some((c) => c.component === ref));

// ---- 1. exact resolution of the researched pair ----------------------------------------------------

describe('exact catalog identity — the researched amplifier and speaker resolve exactly', () => {
  const resolving: [string, string][] = [
    ['TPA711', 'TPA711'],
    ['Texas Instruments TPA711', 'TPA711'],
    ['texas instruments tpa711', 'TPA711'],
    ['CDS-25148-L100', 'CDS-25148-L100'],
    ['Same Sky CDS-25148-L100', 'CDS-25148-L100'],
    ['CDS 25148 L100', 'CDS-25148-L100'], // separator-insensitive tier
  ];
  for (const [query, mpn] of resolving) {
    it(`resolves ${JSON.stringify(query)} to ${mpn}`, async () => {
      expect((await fixtures.resolveExact(query))?.mpn).toBe(mpn);
    });
  }

  it('generic descriptions never resolve (no fuzzy matching)', async () => {
    for (const q of ['a small speaker', 'an audio amplifier', 'PAM8302', 'speaker 8 ohm']) {
      expect(await fixtures.resolveExact(q)).toBeNull();
    }
  });

  it('the fixtures land in the controlled audio categories', async () => {
    const amp = await fixtures.getByMpn('TPA711');
    const spk = await fixtures.getByMpn('CDS-25148-L100');
    expect(amp && partCategoryOf(amp)).toBe('audio-amplifier');
    expect(spk && partCategoryOf(spk)).toBe('speaker');
    expect(amp?.manufacturer).toBe('Texas Instruments');
    expect(spk?.manufacturer).toBe('Same Sky');
  });

  it('the shipped fixtures carry the full modeled audio paths + evidence', async () => {
    const amp = await fixtures.getByMpn('TPA711');
    const spk = await fixtures.getByMpn('CDS-25148-L100');
    const ap = amp && ampAudioPath(amp);
    const sd = spk && speakerAudioData(spk);
    expect(ap).toMatchObject({
      supplyMinVolts: 2.5,
      supplyMaxVolts: 5.5,
      loadMinOhms: 8,
      inputPath: 'IN',
      outputPosPath: 'VO+',
      outputNegPath: 'VO-',
      powerPath: 'VDD',
      groundPath: 'GND',
    });
    expect(ap?.outputPower).toMatchObject({ watts: 0.25, atSupplyVolts: 3.3, atLoadOhms: 8 });
    expect(ap?.evidence).toContain('SLOS230D');
    expect(sd).toMatchObject({ impedanceOhms: 8, ratedPowerWatts: 1.5, terminalPosPath: '+', terminalNegPath: '-' });
    expect(sd?.evidence).toContain('CDS-25148-L100');
  });

  it('the ESP32 fixture models a tone-signal output with evidence; the Pico does not', async () => {
    const esp = await fixtures.getByMpn('ESP32-WROOM-32');
    const pico = await fixtures.getByMpn('RASPBERRY-PI-PICO');
    expect(esp && controllerToneCapability(esp)).toBeDefined();
    expect(pico && controllerToneCapability(pico)).toBeUndefined();
  });
});

// ---- 2. the satisfied simple-tone path -------------------------------------------------------------

describe('the satisfied tone path: exact BOM, safe wiring, no direct MCU→speaker tie', () => {
  it('places the researched pair PLUS the full datasheet application network and wires the BTL topology', async () => {
    const result = await recommender.recommend(TONE_REQ, fixtures);

    expect(result.audioChain?.status).toBe('satisfied');
    expect(result.bom.lines.some((l) => l.mpn === 'TPA711' && l.role === 'audio amplifier')).toBe(true);
    expect(result.bom.lines.some((l) => l.mpn === 'CDS-25148-L100' && l.role === 'speaker')).toBe(true);
    // every REQUIRED application support part is in the BOM with an exact identity and role
    // (consultant correction: no generic unnamed capacitor or resistor may satisfy the circuit)
    const roleOf = (mpn: string) => result.bom.lines.find((l) => l.mpn === mpn)?.role ?? '';
    expect(roleOf('CF14JT10K0')).toMatch(/input resistor.*RI.*10 kΩ/);
    expect(roleOf('CF14JT47K0')).toMatch(/feedback resistor.*RF.*47 kΩ/);
    expect(roleOf('FG28X7R1H474KRT00')).toMatch(/input coupling capacitor.*CI.*0\.47 µF/);
    expect(roleOf('T350C225K035AT')).toMatch(/bypass capacitor.*CB.*2\.2 µF/);
    expect(roleOf('C315C104M5U5TA')).toMatch(/supply decoupling capacitor.*CS.*0\.1 µF/);
    expect(roleOf('UPW1H100MDD')).toMatch(/bulk.*capacitor.*10 µF.*recommended/);

    const amp = result.netlist.components.find((c) => c.kind === 'audio-amplifier')!;
    const spk = result.netlist.components.find((c) => c.kind === 'speaker')!;
    const mcu = result.netlist.components.find((c) => c.kind === 'mcu')!;
    const byMpn = (mpn: string) => result.netlist.components.find((c) => c.mpn === mpn)!;
    const [ci, ri, rf, cb, cs, cbulk] = [
      byMpn('FG28X7R1H474KRT00'),
      byMpn('CF14JT10K0'),
      byMpn('CF14JT47K0'),
      byMpn('T350C225K035AT'),
      byMpn('C315C104M5U5TA'),
      byMpn('UPW1H100MDD'),
    ];

    // controller tone → CI → RI → amp IN (never GPIO straight into IN)
    const toneNet = result.netlist.nets.find((n) => n.name === `${amp.ref}_TONE`)!;
    expect(toneNet.connections.some((c) => c.component === mcu.ref)).toBe(true);
    expect(toneNet.connections).toContainEqual({ component: ci.ref, pin: '1' });
    expect(result.netlist.nets.find((n) => n.name === `${amp.ref}_CI_RI`)?.connections).toEqual([
      { component: ci.ref, pin: '2' },
      { component: ri.ref, pin: '1' },
    ]);
    const inNet = result.netlist.nets.find((n) => n.name === `${amp.ref}_IN`)!;
    expect(inNet.connections).toContainEqual({ component: ri.ref, pin: '2' });
    expect(inNet.connections).toContainEqual({ component: amp.ref, pin: 'IN' });
    expect(inNet.connections).toContainEqual({ component: rf.ref, pin: '1' }); // RF feedback from IN…
    for (const net of result.netlist.nets) {
      const hasMcu = net.connections.some((c) => c.component === mcu.ref);
      const hasIn = net.connections.some((c) => c.component === amp.ref && c.pin === 'IN');
      expect(hasMcu && hasIn).toBe(false); // the direct GPIO→IN wire is impossible
    }

    // amplifier outputs → speaker terminals; RF closes on VO+ (the datasheet feedback topology)
    const pos = result.netlist.nets.find((n) => n.name === `${spk.ref}_POS`)!;
    expect(pos.connections).toContainEqual({ component: amp.ref, pin: 'VO+' });
    expect(pos.connections).toContainEqual({ component: rf.ref, pin: '2' }); // …to VO+
    expect(pos.connections).toContainEqual({ component: spk.ref, pin: '+' });
    expect(result.netlist.nets.find((n) => n.name === `${spk.ref}_NEG`)?.connections).toEqual([
      { component: amp.ref, pin: 'VO-' },
      { component: spk.ref, pin: '-' },
    ]);

    // midrail bypass: CB from BYPASS to ground
    const bypassNet = result.netlist.nets.find((n) => n.name === `${amp.ref}_BYPASS`)!;
    expect(bypassNet.connections).toContainEqual({ component: amp.ref, pin: 'BYPASS' });
    expect(bypassNet.connections).toContainEqual({ component: cb.ref, pin: '1' });

    // amplifier power/ground + decoupling on the rails; deterministic control states on GND
    const vcc = result.netlist.nets.find((n) => n.name === 'VCC')!;
    const gnd = result.netlist.nets.find((n) => n.name === 'GND')!;
    expect(vcc.connections).toContainEqual({ component: amp.ref, pin: 'VDD' });
    expect(vcc.connections).toContainEqual({ component: cs.ref, pin: '1' });
    expect(vcc.connections).toContainEqual({ component: cbulk.ref, pin: '1' });
    expect(gnd.connections).toContainEqual({ component: amp.ref, pin: 'GND' });
    expect(gnd.connections).toContainEqual({ component: cb.ref, pin: '2' });
    expect(gnd.connections).toContainEqual({ component: cs.ref, pin: '2' });
    expect(gnd.connections).toContainEqual({ component: cbulk.ref, pin: '2' });
    expect(gnd.connections).toContainEqual({ component: amp.ref, pin: 'SHUTDOWN' }); // low = enabled
    expect(gnd.connections).toContainEqual({ component: amp.ref, pin: 'SE/BTL' }); // low = BTL mode

    // the speaker touches ONLY the amplifier side — never an MCU pin, never a rail
    for (const net of netsOf(result.netlist, spk.ref)) {
      expect(net.connections.some((c) => c.component === mcu.ref)).toBe(false);
      expect(['VCC', 'GND']).not.toContain(net.name);
    }

    // both requested functions are covered — no omission line, job-fitness met
    expect(result.coverage).toEqual([]);
    expect(result.claims.find((c) => c.verifierId === 'job-fitness')?.status).toBe('satisfied');
    expect(result.claims.find((c) => c.verifierId === 'netlist-graph')?.status).toBe('satisfied');
    // the declared pwmOut is accounted by the amplifier (the MCU-facing consumer)
    expect(result.unaccountedIo).toEqual([]);
  });

  it('composes with the verified battery power chain (holder + regulator + audio in one design)', async () => {
    const req = applyRequirementsDefaults({
      ...TONE_REQ,
      supply: {
        railVolts: 3.3,
        source: 'battery',
        sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.2 },
        sourceHardware: [{ role: 'battery-holder', part: 'Keystone Electronics 2478' }],
        transitions: [{ toVolts: 3.3, via: 'part', part: 'Traco Power TSR 1-2433' }],
      },
      constraints: [{ kind: 'battery-powered', value: true }],
    });
    const result = await recommender.recommend(req, fixtures);
    expect(result.powerChain?.status).toBe('satisfied');
    expect(result.audioChain?.status).toBe('satisfied');
    for (const mpn of ['2478', 'TSR 1-2433', 'TPA711', 'CDS-25148-L100']) {
      expect(result.bom.lines.some((l) => l.mpn === mpn)).toBe(true);
    }
    expect(designPresentationModel(result).status.overall).toBe('ready-for-review');
  });

  it('an UNPROVEN power chain keeps the audio path unknown — no audio hardware on an unproven rail', async () => {
    const req = applyRequirementsDefaults({
      ...TONE_REQ,
      supply: {
        railVolts: 3.3,
        source: 'battery',
        sourceVolts: { nominalVolts: 6 }, // nominal-only: the chain is engaged but unproven
        transitions: [{ toVolts: 3.3, via: 'part', part: 'Traco Power TSR 1-2433' }],
      },
    });
    const result = await recommender.recommend(req, fixtures);
    expect(result.powerChain?.status).not.toBe('satisfied');
    expect(result.audioChain?.status).toBe('unknown');
    expect(result.audioChain?.unresolved.join(' ')).toMatch(/rail .*not proven|power chain/i);
    expect(result.bom.lines.some((l) => l.mpn === 'TPA711')).toBe(false);
    expect(result.bom.lines.some((l) => l.mpn === 'CDS-25148-L100')).toBe(false);
    expect(designPresentationModel(result).status.overall).toBe('blocked');
  });
});

// ---- 3. violated classes ---------------------------------------------------------------------------

describe('violated: proven incompatibilities withhold the audio hardware and disclose', () => {
  it('amplifier supply mismatch: a 12V rail is outside the documented 2.5–5.5V range', async () => {
    const req = applyRequirementsDefaults({
      ...TONE_REQ,
      supply: { railVolts: 12, source: 'mains-adapter' },
    });
    const result = await recommender.recommend(req, fixtures);
    expect(result.audioChain?.status).toBe('violated');
    expect(result.audioChain?.unresolved.join(' ')).toMatch(/12\s?V.*2\.5.*5\.5|outside/i);
    expect(result.bom.lines.some((l) => l.mpn === 'TPA711')).toBe(false);
    expect(result.bom.lines.some((l) => l.mpn === 'CDS-25148-L100')).toBe(false);
    // the requested-function omission surface is preserved, with the honest violated wording
    expect(result.coverage.map((c) => c.request)).toEqual(
      expect.arrayContaining(['speaker (function)', 'audio-amplifier (function)']),
    );
    for (const line of result.coverage) {
      expect(line.reason).toMatch(/cannot work/i);
    }
    expect(designPresentationModel(result).status.overall).toBe('requires-attention');
  });

  it('unsupported speaker impedance: a 4Ω speaker below the amplifier 8Ω minimum is violated', async () => {
    const spk4 = testPart('SPK-4OHM', 'Speakers', [
      attr('impedance', '4 Ohms'),
      attr('audio_rated_power', '1.5 W'),
      attr('audio_terminal_pos', '+'),
      attr('audio_terminal_neg', '-'),
      attr('audio_path_evidence', 'synthetic datasheet citation'),
    ]);
    const result = await recommender.recommend(TONE_REQ, withAudioCatalog({ speaker: [spk4] }));
    expect(result.audioChain?.status).toBe('violated');
    expect(result.audioChain?.unresolved.join(' ')).toMatch(/4\s?Ω.*8/);
    expect(result.bom.lines.some((l) => l.mpn === 'SPK-4OHM' || l.mpn === 'TPA711')).toBe(false);
  });

  it('output-power condition above the speaker rating is violated', async () => {
    const hotAmp = testPart('AMP-HOT', 'Audio Amplifiers', [
      ...fullAmpAttrs().filter((a) => a.key !== 'audio_output_power'),
      attr('audio_output_power', '3 W'), // documented 3 W at 3.3 V into 8 Ω vs the 1.5 W rating
    ]);
    const result = await recommender.recommend(TONE_REQ, withAudioCatalog({ amplifier: [hotAmp] }));
    expect(result.audioChain?.status).toBe('violated');
    expect(result.audioChain?.unresolved.join(' ')).toMatch(/3\s?W.*1\.5\s?W|exceeds/i);
    expect(result.bom.lines.some((l) => l.mpn === 'AMP-HOT')).toBe(false);
  });
});

// ---- 4. unknown classes ----------------------------------------------------------------------------

describe('unknown: missing evidence withholds the audio hardware (never guessed)', () => {
  it('missing speaker rated-power evidence stays unknown', async () => {
    const noPower = testPart(
      'SPK-NOPOWER',
      'Speakers',
      fullSpeakerAttrs().filter((a) => a.key !== 'audio_rated_power'),
    );
    const result = await recommender.recommend(TONE_REQ, withAudioCatalog({ speaker: [noPower] }));
    expect(result.audioChain?.status).toBe('unknown');
    expect(result.bom.lines.some((l) => l.mpn === 'SPK-NOPOWER')).toBe(false);
    for (const line of result.coverage) {
      expect(line.reason).toMatch(/could not be verified/i);
    }
  });

  it('an amplifier without a modeled signal-input path stays unknown', async () => {
    const noIn = testPart(
      'AMP-NOIN',
      'Audio Amplifiers',
      fullAmpAttrs().filter((a) => a.key !== 'audio_input_path'),
    );
    const result = await recommender.recommend(TONE_REQ, withAudioCatalog({ amplifier: [noIn] }));
    expect(result.audioChain?.status).toBe('unknown');
    expect(result.bom.lines.some((l) => l.mpn === 'AMP-NOIN')).toBe(false);
  });

  it('an amplifier without modeled speaker-output paths stays unknown', async () => {
    const noOut = testPart(
      'AMP-NOOUT',
      'Audio Amplifiers',
      fullAmpAttrs().filter((a) => a.key !== 'audio_output_pos'),
    );
    const result = await recommender.recommend(TONE_REQ, withAudioCatalog({ amplifier: [noOut] }));
    expect(result.audioChain?.status).toBe('unknown');
  });

  it('an output-power condition that cannot be compared deterministically stays unknown', async () => {
    const fiveVoltOnly = testPart('AMP-5VONLY', 'Audio Amplifiers', [
      ...fullAmpAttrs().filter((a) => a.key !== 'audio_output_power_supply'),
      attr('audio_output_power_supply', '5 V'), // documented at 5 V — not comparable on a 3.3 V rail
    ]);
    const result = await recommender.recommend(TONE_REQ, withAudioCatalog({ amplifier: [fiveVoltOnly] }));
    expect(result.audioChain?.status).toBe('unknown');
    expect(result.audioChain?.unresolved.join(' ')).toMatch(/cannot be .*compared|not.*compar/i);
  });

  it('an unmodeled controller tone output stays unknown (Pico has no modeled tone signal)', async () => {
    const req = applyRequirementsDefaults({ ...TONE_REQ, mcu: { family: 'rp2040' } });
    const result = await recommender.recommend(req, fixtures);
    expect(result.audioChain?.status).toBe('unknown');
    expect(result.audioChain?.unresolved.join(' ')).toMatch(/tone-signal|tone signal|controller/i);
    expect(result.bom.lines.some((l) => l.mpn === 'TPA711')).toBe(false);
  });

  it('generic attribute-less amplifier and speaker remain unresolved — never placed', async () => {
    const genericAmp = testPart('GENERIC-AMP-MOD', 'Audio Amplifiers', [], 'Generic');
    const genericSpk = testPart('GENERIC-SPEAKER', 'Speakers', [], 'Generic');
    const result = await recommender.recommend(
      TONE_REQ,
      withAudioCatalog({ amplifier: [genericAmp], speaker: [genericSpk] }),
    );
    expect(result.audioChain?.status).toBe('unknown');
    expect(result.bom.lines.some((l) => l.mpn.startsWith('GENERIC'))).toBe(false);
  });
});

// ---- 5. a speaker is never driven directly from an MCU pin -----------------------------------------

describe('no direct MCU→speaker connection, ever', () => {
  it('with NO amplifier in the catalog the speaker is withheld — not wired to a GPIO', async () => {
    const result = await recommender.recommend(TONE_REQ, withAudioCatalog({ amplifier: [] }));
    expect(result.audioChain?.status).toBe('unknown');
    expect(result.audioChain?.unresolved.join(' ')).toMatch(/never driven directly|amplifier/i);
    // the speaker is NOT placed at all: no component, no net, no BOM line
    expect(result.netlist.components.some((c) => c.kind === 'speaker')).toBe(false);
    expect(result.bom.lines.some((l) => l.mpn === 'CDS-25148-L100')).toBe(false);
    // the omission surface: the amplifier tag keeps the legacy empty-category wording; the speaker
    // tag discloses the unverified path
    expect(result.coverage).toContainEqual({
      request: 'audio-amplifier (function)',
      reason: 'no part available in its category',
    });
    expect(result.coverage.some((c) => c.request === 'speaker (function)')).toBe(true);
  });

  it('a speaker-only request (no audio-amplifier tag) still routes through the amplifier', async () => {
    const req = applyRequirementsDefaults({ ...TONE_REQ, functions: ['speaker'] });
    const result = await recommender.recommend(req, fixtures);
    expect(result.audioChain?.status).toBe('satisfied');
    // the amplifier arrives as required support hardware, disclosed in the BOM
    expect(result.bom.lines.some((l) => l.mpn === 'TPA711')).toBe(true);
    const spk = result.netlist.components.find((c) => c.kind === 'speaker')!;
    const mcu = result.netlist.components.find((c) => c.kind === 'mcu')!;
    for (const net of netsOf(result.netlist, spk.ref)) {
      expect(net.connections.some((c) => c.component === mcu.ref)).toBe(false);
    }
  });
});

// ---- 5b. the required application support network (consultant correction) --------------------------

describe('the datasheet application network is REQUIRED — a bare IC plus speaker cannot become Ready', () => {
  it('an amplifier without a modeled application support network stays unknown; nothing places', async () => {
    const bareIc = testPart('AMP-BARE-IC', 'Audio Amplifiers', [
      // the electrical path IS fully modeled — but no application support network is
      ...supportlessAmpAttrs(),
    ]);
    const result = await recommender.recommend(TONE_REQ, withAudioCatalog({ amplifier: [bareIc] }));
    expect(result.audioChain?.status).toBe('unknown');
    expect(result.audioChain?.unresolved.join(' ')).toMatch(/application support network/i);
    expect(result.bom.lines.some((l) => l.mpn === 'AMP-BARE-IC' || l.mpn === 'CDS-25148-L100')).toBe(false);
    expect(designPresentationModel(result).status.overall).not.toBe('ready-for-review');
  });

  it('missing input coupling/gain components block: no capacitors in the catalog stays unknown', async () => {
    const result = await recommender.recommend(TONE_REQ, withAudioCatalog({ capacitor: [] }));
    expect(result.audioChain?.status).toBe('unknown');
    expect(result.audioChain?.unresolved.join(' ')).toMatch(/input coupling capacitor/i);
    expect(result.bom.lines.some((l) => l.mpn === 'TPA711')).toBe(false);
    expect(designPresentationModel(result).status.overall).not.toBe('ready-for-review');
  });

  it('missing midrail bypass blocks: a catalog without the 2.2 µF capacitor stays unknown', async () => {
    const ci = (await fixtures.getByMpn('FG28X7R1H474KRT00'))!;
    const cs = (await fixtures.getByMpn('C315C104M5U5TA'))!;
    const result = await recommender.recommend(TONE_REQ, withAudioCatalog({ capacitor: [ci, cs] }));
    expect(result.audioChain?.status).toBe('unknown');
    expect(result.audioChain?.unresolved.join(' ')).toMatch(/bypass capacitor/i);
    expect(result.bom.lines.some((l) => l.mpn === 'TPA711')).toBe(false);
  });

  it('missing required supply decoupling blocks: a catalog without the 0.1 µF capacitor stays unknown', async () => {
    const ci = (await fixtures.getByMpn('FG28X7R1H474KRT00'))!;
    const cb = (await fixtures.getByMpn('T350C225K035AT'))!;
    const result = await recommender.recommend(TONE_REQ, withAudioCatalog({ capacitor: [ci, cb] }));
    expect(result.audioChain?.status).toBe('unknown');
    expect(result.audioChain?.unresolved.join(' ')).toMatch(/supply decoupling capacitor/i);
  });

  it('missing gain resistors block: a catalog with only the 220 Ω resistor stays unknown', async () => {
    const r220 = (await fixtures.getByMpn('CF14JT220R'))!;
    const result = await recommender.recommend(TONE_REQ, withAudioCatalog({ resistor: [r220] }));
    expect(result.audioChain?.status).toBe('unknown');
    expect(result.audioChain?.unresolved.join(' ')).toMatch(/input resistor/i);
    expect(result.bom.lines.some((l) => l.mpn === 'TPA711')).toBe(false);
  });

  it('the RECOMMENDED bulk capacitor is placed when available but its absence does not block', async () => {
    const ci = (await fixtures.getByMpn('FG28X7R1H474KRT00'))!;
    const cb = (await fixtures.getByMpn('T350C225K035AT'))!;
    const cs = (await fixtures.getByMpn('C315C104M5U5TA'))!;
    // catalog carries the three REQUIRED capacitors but not the recommended 10 µF bulk
    const result = await recommender.recommend(TONE_REQ, withAudioCatalog({ capacitor: [ci, cb, cs] }));
    expect(result.audioChain?.status).toBe('satisfied');
    expect(result.bom.lines.some((l) => l.mpn === 'UPW1H100MDD')).toBe(false);
    // with the full catalog it IS placed (locked in the satisfied-path test above)
  });
});

// ---- 6. the capability boundary and the not-checked ceiling ----------------------------------------

describe('capability boundary: tones only — music is never claimed, loudness is never verified', () => {
  it('the rendered design states the tone-only capability and the audio not-checked ceiling', async () => {
    const result = await recommender.recommend(TONE_REQ, fixtures);
    const text = renderArtifactText(result);
    expect(text).toContain(AUDIO_CAPABILITY_NOTE);
    expect(text).toContain(AUDIO_NOT_CHECKED_NOTE);
    // the ceiling names every unchecked dimension the operator listed
    for (const dim of ['loudness', 'fidelity', 'enclosure', 'current draw', 'battery life']) {
      expect(AUDIO_NOT_CHECKED_NOTE.toLowerCase()).toContain(dim);
    }
    // never an endorsement of richer audio or verified loudness
    expect(text.toLowerCase()).not.toContain('medium loudness');
    expect(text.toLowerCase()).not.toMatch(/plays music|music playback is (provided|supported)/);
  });

  it('a music request routed to notes stays visibly unfulfilled beside the tone-only boundary', async () => {
    const req = applyRequirementsDefaults({
      ...TONE_REQ,
      notes: 'Wants the alarm to play MP3 music clips — recorded-audio playback is not representable.',
    });
    const result = await recommender.recommend(req, fixtures);
    const text = renderArtifactText(result);
    // the notes surface carries the request verbatim AND the capability note bounds the design
    expect(text).toContain('MP3 music clips');
    expect(text).toContain(AUDIO_CAPABILITY_NOTE);
    // placing a speaker + amplifier never flips a music request to fulfilled anywhere in the render
    expect(text.toLowerCase()).not.toMatch(/music.*(fulfilled|supported|provided|verified)/);
  });

  it('the presentation model carries the audio section exactly when the chain is engaged', async () => {
    const withAudio = await recommender.recommend(TONE_REQ, fixtures);
    const m = designPresentationModel(withAudio);
    expect(m.audio).toBeDefined();
    expect(m.audio?.resolved?.amplifier).toContain('TPA711');
    expect(m.audio?.resolved?.speaker).toContain('CDS-25148-L100');
    expect(m.audio?.resolved?.speakerImpedance).toContain('8');
    expect(m.audio?.resolved?.supplyRelationship).toMatch(/3\.3 V.*2\.5.*5\.5/);
    expect(m.audio?.resolved?.signalPath).toMatch(/IN/);

    const noAudio = await recommender.recommend(
      applyRequirementsDefaults({ ...TONE_REQ, functions: ['button'], io: { ...DEFAULT_IO, digitalIn: 1 } }),
      fixtures,
    );
    expect(designPresentationModel(noAudio).audio).toBeUndefined();
  });
});

// ---- 7. legacy shapes stay byte-identical ----------------------------------------------------------

describe('legacy: designs without audio tags carry no audioChain and render unchanged', () => {
  it('a non-audio request has no audioChain key and no audio section in the render', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'sensor-logger',
      mcu: { family: 'esp32' },
      supply: { railVolts: 3.3, source: 'usb' },
      functions: ['temperature'],
      io: { ...DEFAULT_IO, digitalIn: 1 },
    });
    const result = await recommender.recommend(req, fixtures);
    expect('audioChain' in result).toBe(false);
    const text = renderArtifactText(result);
    expect(text).not.toContain('Audio output');
    expect(text).not.toContain(AUDIO_CAPABILITY_NOTE);
  });

  it('the prior power-source hardware scenario is unchanged by the audio slice', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'other',
      mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
      supply: {
        railVolts: 3.3,
        source: 'battery',
        sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.2 },
        sourceHardware: [{ role: 'battery-holder', part: 'Keystone Electronics 2478' }],
        transitions: [{ toVolts: 3.3, via: 'part', part: 'Traco Power TSR 1-2433' }],
      },
      functions: ['button'],
      io: { ...DEFAULT_IO, digitalIn: 1 },
      constraints: [{ kind: 'battery-powered', value: true }],
    });
    const result = await recommender.recommend(req, fixtures);
    expect(result.powerChain?.status).toBe('satisfied');
    expect('audioChain' in result).toBe(false);
    expect(result.bom.lines.map((l) => l.mpn)).toEqual(
      expect.arrayContaining(['ESP32-WROOM-32', '2478', 'TSR 1-2433']),
    );
    expect(result.bom.lines.some((l) => l.mpn === 'TPA711' || l.mpn === 'CDS-25148-L100')).toBe(false);
  });
});

// ---- 8. the assessor in isolation (deterministic three-valued contract) ----------------------------

describe('assessAudioChain — pure three-valued contract', () => {
  const espFixture = async () => (await fixtures.getByMpn('ESP32-WROOM-32'))!;
  const ampFixture = async () => (await fixtures.getByMpn('TPA711'))!;
  const spkFixture = async () => (await fixtures.getByMpn('CDS-25148-L100'))!;

  it('is not engaged without an audio function tag', () => {
    const req = applyRequirementsDefaults({ functions: ['button'] });
    expect(audioChainEngaged(req)).toBe(false);
    const a = assessAudioChain(req, { railProven: true });
    expect(a.engaged).toBe(false);
    expect(a.status).toBe('satisfied');
  });

  it('satisfied requires every element; each absence degrades to unknown, never a guess', async () => {
    const req = TONE_REQ;
    const [esp, amp, spk] = [await espFixture(), await ampFixture(), await spkFixture()];
    const support = await resolveAudioSupport(amp, fixtures);
    const full = assessAudioChain(req, {
      mcuPart: esp,
      amplifier: amp,
      speaker: spk,
      railProven: true,
      support,
    });
    expect(full.status).toBe('satisfied');
    expect(full.resolved).toBeDefined();
    expect(full.unresolved).toEqual([]);

    for (const partial of [
      { amplifier: amp, speaker: spk, railProven: true, support }, // no controller
      { mcuPart: esp, speaker: spk, railProven: true }, // no amplifier
      { mcuPart: esp, amplifier: amp, railProven: true, support }, // no speaker
      { mcuPart: esp, amplifier: amp, speaker: spk, railProven: false, support }, // unproven rail
      { mcuPart: esp, amplifier: amp, speaker: spk, railProven: true }, // no resolved support network
    ]) {
      const a = assessAudioChain(req, partial);
      expect(a.status).toBe('unknown');
      expect(a.resolved).toBeUndefined();
      expect(a.unresolved.length).toBeGreaterThan(0);
    }
  });

  it('a rail of 0 (unspecified) is unknown, never satisfied', async () => {
    const req = applyRequirementsDefaults({ ...TONE_REQ, supply: { railVolts: 0, source: 'unspecified' } });
    const amp = await ampFixture();
    const a = assessAudioChain(req, {
      mcuPart: await espFixture(),
      amplifier: amp,
      speaker: await spkFixture(),
      railProven: true,
      support: await resolveAudioSupport(amp, fixtures),
    });
    expect(a.status).toBe('unknown');
  });
});
