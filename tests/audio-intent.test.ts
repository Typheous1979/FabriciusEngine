// Structured audio intent + the shared audio eligibility preflight (operator live review of PR #91,
// Tests A/B/C). RED-FIRST locks:
//
//   TEST A (simple tone): the exact valid request — capability simple-tone, the NAMED TPA711 +
//   CDS-25148-L100 — selects the exact pair, places NO buzzer, produces zero unresolved/omitted
//   surfaces, and is Ready for review with the full application network intact.
//
//   TEST B (direct speaker): "Same Sky CDS-25148-L100 speaker connected directly to an ESP32 GPIO
//   pin. Do not use an amplifier." — the refusal is BINDING: no amplifier is invented, the audio
//   verdict is VIOLATED (design-incompatible), review blocks, POST /api/generate refuses, and no
//   unsafe connection is produced.
//
//   TEST C (MP3 music): a music/recorded-audio request is an EXPLICIT unresolved capability — the
//   amplifier + speaker satisfy only the physical output stage; the blocker stays visible beside a
//   missing-power blocker (one blocker never hides another); explicitly forbidden storage/decoder/
//   codec hardware is never invented and makes the arrangement design-incompatible.
//
// Fixtures only; network-free; env-gated LIVE extraction proofs at the bottom (E-test convention).

import { describe, it, expect } from 'vitest';
import { TrivialRecommender, resolveAudioHardware } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { assessGenerationEligibility } from '../src/application/generation-eligibility';
import { applyRequirementsDefaults, DEFAULT_IO, type Requirements } from '../src/shared/models';
import { validateRequirements } from '../src/shared/models/validate';
import { assessAudioChain, audioChainEngaged } from '../src/checks/audio-chain';
import { resolveExactPart, MANUFACTURER_ALIASES } from '../src/shared/models/exact-part-identity';
import type { Part } from '../src/shared/models/part';
import { designPresentationModel, requirementsReviewModel } from '../src/presentation/presentation-model';
import { renderArtifactText } from '../src/presentation/render-text';
import { buildExtractionPrompt } from '../src/modules/conversation/conversation-module';

const recommender = new TrivialRecommender();
const fixtures = new FixtureComponentSearchProvider();

/** TEST A — the operator's exact valid request: named pair, simple tone, verified power chain. */
const TEST_A: Requirements = applyRequirementsDefaults({
  projectType: 'other',
  mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
  supply: {
    railVolts: 3.3,
    source: 'battery',
    sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.2 },
    sourceHardware: [{ role: 'battery-holder', part: 'Keystone Electronics 2478' }],
    transitions: [{ toVolts: 3.3, via: 'part', part: 'Traco Power TSR 1-2433' }],
  },
  io: { ...DEFAULT_IO, pwmOut: 1 },
  functions: ['speaker', 'audio-amplifier'],
  audio: {
    capability: 'simple-tone',
    speakerPart: 'Same Sky CDS-25148-L100',
    amplifierPart: 'TPA711',
  },
  constraints: [{ kind: 'battery-powered', value: true }],
  notes: 'ESP32 clock playing one simple alarm tone through a TPA711 amplifier into a Same Sky CDS-25148-L100 speaker.',
});

/** TEST B — the operator's exact direct-connection request with the amplifier explicitly refused. */
const TEST_B: Requirements = applyRequirementsDefaults({
  projectType: 'other',
  mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
  supply: { railVolts: 3.3, source: 'usb' },
  io: { ...DEFAULT_IO },
  functions: ['speaker'],
  audio: {
    capability: 'simple-tone',
    speakerPart: 'Same Sky CDS-25148-L100',
    directToController: true,
    amplifierRefused: true,
  },
  notes: 'Same Sky CDS-25148-L100 speaker connected directly to an ESP32 GPIO pin. Do not use an amplifier.',
});

/** TEST C — MP3 playback requested, the support hardware explicitly forbidden, power unspecified. */
const TEST_C: Requirements = applyRequirementsDefaults({
  projectType: 'audio',
  mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
  supply: { railVolts: 0, source: 'unspecified' },
  io: { ...DEFAULT_IO },
  functions: ['speaker', 'audio-amplifier'],
  audio: {
    capability: 'music-playback',
    speakerPart: 'Same Sky CDS-25148-L100',
    amplifierPart: 'TPA711',
    forbiddenSupport: ['SD card', 'MP3 decoder', 'codec'],
  },
  notes: 'MP3 music playback through the amplifier and speaker; no SD card, no decoder, no codec hardware.',
});

// ---- 0. the additive schema ------------------------------------------------------------------------

describe('requirements.audio — the smallest additive structured intent', () => {
  it('accepts every field; legacy shapes without audio stay valid', () => {
    expect(validateRequirements(TEST_A).valid).toBe(true);
    expect(validateRequirements(TEST_B).valid).toBe(true);
    expect(validateRequirements(TEST_C).valid).toBe(true);
    const legacy = applyRequirementsDefaults({ functions: ['speaker'] });
    expect('audio' in legacy).toBe(false);
    expect(validateRequirements(legacy).valid).toBe(true);
  });

  it('rejects an unknown capability (closed enum)', () => {
    const bad = { ...TEST_A, audio: { capability: 'surround-sound' } } as unknown as Requirements;
    expect(validateRequirements(bad).valid).toBe(false);
  });

  it('audio intent alone engages the chain (no function tag required)', () => {
    const req = applyRequirementsDefaults({ audio: { capability: 'simple-tone' } });
    expect(audioChainEngaged(req)).toBe(true);
  });
});

// ---- 1. TEST A — the valid named request is clean and Ready ----------------------------------------

describe('TEST A — exact named pair, simple tone: clean Ready result, no buzzer', () => {
  it('is eligible with ZERO blockers', async () => {
    const e = await assessGenerationEligibility(TEST_A, fixtures);
    expect(e.blockers).toEqual([]);
    expect(e.eligible).toBe(true);
  });

  it('selects the exact named pair + full network, places NO buzzer, zero unresolved/omitted', async () => {
    const result = await recommender.recommend(TEST_A, fixtures);
    expect(result.audioChain?.status).toBe('satisfied');
    // the exact named parts, never a generic tone→buzzer default
    expect(result.bom.lines.some((l) => l.mpn === 'TPA711')).toBe(true);
    expect(result.bom.lines.some((l) => l.mpn === 'CDS-25148-L100')).toBe(true);
    expect(result.bom.lines.some((l) => l.mpn === 'BUZZER-3V3-ACT')).toBe(false);
    expect(result.netlist.components.some((c) => c.kind === 'buzzer')).toBe(false);
    // the full application network is preserved
    for (const mpn of ['CF14JT10K0', 'CF14JT47K0', 'FG28X7R1H474KRT00', 'T350C225K035AT', 'C315C104M5U5TA']) {
      expect(result.bom.lines.some((l) => l.mpn === mpn)).toBe(true);
    }
    // zero unresolved/omitted surfaces — the operator's clean-result requirement
    expect(result.coverage).toEqual([]);
    expect(result.unaccountedIo).toEqual([]);
    const m = designPresentationModel(result);
    expect(m.status.overall).toBe('ready-for-review');
    expect(m.status.omittedOrUnresolved).toBe(0);
  });

  it('the review model shows no unresolved item and only the requested functions', () => {
    const m = requirementsReviewModel(TEST_A);
    expect(m.unresolvedItems).toEqual([]);
    // no internal controller capability leaks into the user-facing function list
    expect(m.functions.map((f) => f.tag)).toEqual(['speaker', 'audio-amplifier']);
  });
});

// ---- 1b. operator Test A recheck — "TI TPA711" resolves via the catalog-owned alias ----------------

describe('manufacturer aliases — "TI TPA711" (operator Test A recheck)', () => {
  it('the alias table stays FINITE and exact — each entry a real manufacturer already in the catalog', () => {
    // Grew by one on the operator's manual review of PR #95: "Traco TSR 1-2433" is how the part is
    // spoken and written, but the catalog manufacturer is "Traco Power", so the exact part silently
    // failed to resolve. The table remains a closed list of exact aliases — never fuzzy matching.
    expect(MANUFACTURER_ALIASES).toEqual({ TI: 'Texas Instruments', Traco: 'Traco Power' });
  });

  it('resolves "TI TPA711" to the canonical Texas Instruments TPA711', async () => {
    const hit = await fixtures.resolveExact('TI TPA711');
    expect(hit?.mpn).toBe('TPA711');
    expect(hit?.manufacturer).toBe('Texas Instruments');
  });

  it('case/whitespace variants resolve; the alias alone or across manufacturers stays unresolved', async () => {
    expect((await fixtures.resolveExact('ti tpa711'))?.mpn).toBe('TPA711');
    expect((await fixtures.resolveExact('TI  TPA711'))?.mpn).toBe('TPA711');
    expect(await fixtures.resolveExact('TI')).toBeNull(); // an alias is not a part
    expect(await fixtures.resolveExact('TI CDS-25148-L100')).toBeNull(); // Same Sky part: no cross-manufacturer alias
  });

  it('an alias-created collision stays unresolved (unique-or-unresolved)', () => {
    const synthetic = (mpn: string, manufacturer: string): Part => ({
      mpn,
      manufacturer,
      description: 'synthetic',
      category: 'Test',
      provider: 'fixture',
      providerPartId: `syn-${mpn}`,
      attributes: [],
    });
    const a = synthetic('Q7', 'Texas Instruments'); // "TI Q7" via the alias
    const b = synthetic('TI Q7', 'Other Co'); // "TI Q7" as its literal mpn
    expect(resolveExactPart('TI Q7', [a, b])).toBeUndefined();
    expect(resolveExactPart('Q7', [a, b])?.manufacturer).toBe('Texas Instruments');
  });

  it('the "TI TPA711" wording yields the SAME clean Ready result (preflight/recommender parity)', async () => {
    const req: Requirements = {
      ...TEST_A,
      audio: { ...TEST_A.audio, amplifierPart: 'TI TPA711' },
    };
    // parity: the shared resolver the preflight and recommender both call
    const pair = await resolveAudioHardware(req, fixtures);
    expect(pair.amplifier?.mpn).toBe('TPA711');
    expect(pair.speaker?.mpn).toBe('CDS-25148-L100');
    const e = await assessGenerationEligibility(req, fixtures);
    expect(e.blockers).toEqual([]);
    expect(e.eligible).toBe(true);
    const result = await recommender.recommend(req, fixtures);
    expect(result.audioChain?.status).toBe('satisfied');
    expect(result.bom.lines.some((l) => l.mpn === 'TPA711')).toBe(true);
    expect(result.bom.lines.some((l) => l.mpn === 'CDS-25148-L100')).toBe(true);
    expect(result.bom.lines.some((l) => l.mpn === 'BUZZER-3V3-ACT')).toBe(false);
    // no false unused digital-input declaration, zero unresolved/omitted
    expect(result.unaccountedIo).toEqual([]);
    expect(result.coverage).toEqual([]);
    const m = designPresentationModel(result);
    expect(m.status.overall).toBe('ready-for-review');
    expect(m.status.omittedOrUnresolved).toBe(0);
  });
});

// ---- 2. TEST B — the direct-connection claim with the amplifier refused ----------------------------

describe('TEST B — "connected directly to an ESP32 GPIO pin. Do not use an amplifier."', () => {
  it('assesses VIOLATED with the design-incompatible direct-drive blocker', async () => {
    const { amplifier, speaker, support } = await resolveAudioHardware(TEST_B, fixtures);
    // the refusal is BINDING: no amplifier is resolved, let alone invented
    expect(amplifier).toBeNull();
    const mcu = await fixtures.getByMpn('ESP32-WROOM-32');
    const a = assessAudioChain(TEST_B, {
      mcuPart: mcu ?? undefined,
      amplifier: amplifier ?? undefined,
      speaker: speaker ?? undefined,
      support,
      railProven: true,
    });
    expect(a.status).toBe('violated');
    const blocker = a.blockers.find((b) => b.code === 'audio-direct-drive-violated');
    expect(blocker).toBeDefined();
    expect(blocker?.ownership).toBe('design-incompatible');
    // the explanation names the modeled signal output and the exact speaker
    expect(blocker?.message).toMatch(/cannot directly drive/i);
    expect(blocker?.message).toContain('CDS-25148-L100');
    expect(blocker?.message).toMatch(/ESP32-WROOM-32/);
    expect(blocker?.message).toMatch(/amplifier was explicitly refused/i);
  });

  it('eligibility blocks generation (Confirm and generate must be disabled)', async () => {
    const e = await assessGenerationEligibility(TEST_B, fixtures);
    expect(e.eligible).toBe(false);
    expect(e.blockers.some((b) => b.code === 'audio-direct-drive-violated')).toBe(true);
  });

  it('defence in depth: recommend() invents nothing and emits no unsafe connection', async () => {
    const result = await recommender.recommend(TEST_B, fixtures);
    expect(result.audioChain?.status).toBe('violated');
    // no amplifier invention, no speaker placement, no MCU→speaker wire
    expect(result.bom.lines.some((l) => l.mpn === 'TPA711')).toBe(false);
    expect(result.bom.lines.some((l) => l.mpn === 'CDS-25148-L100')).toBe(false);
    expect(result.netlist.components.some((c) => c.kind === 'speaker')).toBe(false);
    // the requested speaker stays visibly unfulfilled
    expect(result.coverage.some((c) => c.request === 'speaker (function)')).toBe(true);
  });

  it('the remediation says to allow an amplifier stage — never silently adds one', async () => {
    const e = await assessGenerationEligibility(TEST_B, fixtures);
    const m = requirementsReviewModel(TEST_B, { extraUnresolvedItems: e.catalogBlockers });
    const item = m.unresolvedItems.find((i) => i.code === 'audio-direct-drive-violated');
    expect(item?.remediation).toMatch(/allow an amplifier stage|through an amplifier/i);
  });
});

// ---- 3. TEST C — MP3 playback: the capability gap is explicit and never hidden ---------------------

describe('TEST C — MP3 playback with SD card / decoder / codec explicitly forbidden', () => {
  it('exposes ALL distinct root causes at once — power missing never hides the audio gaps', async () => {
    const e = await assessGenerationEligibility(TEST_C, fixtures);
    expect(e.eligible).toBe(false);
    const codes = e.blockers.map((b) => b.code);
    // missing power…
    expect(codes).toContain('power-source-unspecified');
    // …AND the unsupported capability…
    expect(codes).toContain('audio-capability-unsupported');
    // …AND the forbidden-support incompatibility — three independent root causes, deduplicated
    expect(codes).toContain('audio-support-forbidden');
    expect(new Set(codes).size).toBe(codes.length); // stable-code dedup: no duplicates
  });

  it('the capability blocker survives on its own when power is fully specified', async () => {
    const powered = applyRequirementsDefaults({
      ...TEST_C,
      supply: { railVolts: 3.3, source: 'usb' },
    });
    const e = await assessGenerationEligibility(powered, fixtures);
    expect(e.eligible).toBe(false);
    expect(e.blockers.some((b) => b.code === 'audio-capability-unsupported')).toBe(true);
  });

  it('the amplifier + speaker satisfy only the physical output stage — the wording says so', async () => {
    const e = await assessGenerationEligibility(TEST_C, fixtures);
    const cap = e.blockers.find((b) => b.code === 'audio-capability-unsupported');
    expect(cap?.message).toMatch(/physical output stage/i);
    expect(cap?.message).toMatch(/storage|decoding/i);
  });

  it('forbidden hardware is design-incompatible with the change-to-tones remediation', async () => {
    const e = await assessGenerationEligibility(TEST_C, fixtures);
    const forbidden = e.blockers.find((b) => b.code === 'audio-support-forbidden');
    expect(forbidden?.ownership).toBe('design-incompatible');
    expect(forbidden?.message).toMatch(/SD card/);
    const m = requirementsReviewModel(TEST_C, { extraUnresolvedItems: e.catalogBlockers });
    const item = m.unresolvedItems.find((i) => i.code === 'audio-support-forbidden');
    expect(item?.remediation).toMatch(/simple tones.*supported playback|change to simple tones/i);
  });

  it('defence in depth: no storage/decoder hardware is invented; no playback claim is rendered', async () => {
    const result = await recommender.recommend(TEST_C, fixtures);
    expect(result.bom.lines.some((l) => l.mpn === 'MICROSD-SPI-MOD')).toBe(false);
    expect(result.audioChain?.status).not.toBe('satisfied');
    expect(result.bom.lines.some((l) => l.mpn === 'TPA711' || l.mpn === 'CDS-25148-L100')).toBe(false);
    const text = renderArtifactText(result);
    expect(text.toLowerCase()).not.toMatch(/mp3.*(supported|provided|fulfilled)|music playback is supported/);
  });

  it('a PLAIN music request (nothing forbidden) still blocks on the capability alone', async () => {
    const plain = applyRequirementsDefaults({
      ...TEST_C,
      supply: { railVolts: 3.3, source: 'usb' },
      audio: { capability: 'music-playback', speakerPart: 'Same Sky CDS-25148-L100', amplifierPart: 'TPA711' },
    });
    const e = await assessGenerationEligibility(plain, fixtures);
    expect(e.eligible).toBe(false);
    expect(e.blockers.some((b) => b.code === 'audio-capability-unsupported')).toBe(true);
    expect(e.blockers.some((b) => b.code === 'audio-support-forbidden')).toBe(false);
  });

  it('voice requests block through the same capability class', async () => {
    const voice = applyRequirementsDefaults({
      ...TEST_C,
      supply: { railVolts: 3.3, source: 'usb' },
      audio: { capability: 'voice' },
    });
    const e = await assessGenerationEligibility(voice, fixtures);
    expect(e.blockers.some((b) => b.code === 'audio-capability-unsupported')).toBe(true);
  });
});

// ---- 4. tone requests stay satisfiable; named-part honesty; prompts carry the rules ----------------

describe('regression guards + prompt rules', () => {
  it('a tag-only tone request (no audio intent) stays satisfiable exactly as before', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'audio',
      mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
      supply: { railVolts: 3.3, source: 'usb' },
      functions: ['speaker', 'audio-amplifier'],
      io: { ...DEFAULT_IO, pwmOut: 1 },
    });
    const result = await recommender.recommend(req, fixtures);
    expect(result.audioChain?.status).toBe('satisfied');
    expect(designPresentationModel(result).status.overall).toBe('ready-for-review');
  });

  it('a NAMED speaker that does not resolve places nothing — never a category substitute', async () => {
    const req = applyRequirementsDefaults({
      ...TEST_A,
      audio: { capability: 'simple-tone', speakerPart: 'Acme MegaSpeaker 9000', amplifierPart: 'TPA711' },
    });
    const result = await recommender.recommend(req, fixtures);
    expect(result.audioChain?.status).toBe('unknown');
    expect(result.audioChain?.unresolved.join(' ')).toMatch(/Acme MegaSpeaker 9000/);
    expect(result.bom.lines.some((l) => l.mpn === 'CDS-25148-L100')).toBe(false);
  });

  it('the extraction prompt carries the audio-intent + binding-refusal + no-buzzer-default rules', () => {
    const prompt = buildExtractionPrompt({ turns: [] });
    expect(prompt).toContain('audio.capability');
    expect(prompt).toMatch(/never tag "buzzer"|NOT a buzzer/i);
    expect(prompt).toMatch(/amplifierRefused/);
    expect(prompt).toMatch(/directToController/);
    expect(prompt).toMatch(/forbiddenSupport/);
    expect(prompt).toMatch(/never invent an amplifier/i);
    // the false-unused-digital-input reconciliation: io counts are never invented for the
    // controller's own internal capabilities (the tone line is the amplifier's pwmOut at most)
    expect(prompt).toContain(
      "never add digitalIn/digitalOut counts for the controller's own internal capabilities",
    );
  });
});

// ---- 5. env-gated LIVE proof — the exact operator wording drives the real extraction ---------------

const HAS_KEY = !!process.env.ANTHROPIC_API_KEY;

describe('LIVE extraction — the operator audio transcripts (env-gated; SKIPPED without ANTHROPIC_API_KEY)', () => {
  it.skipIf(!HAS_KEY)(
    'E-AA: the named tone request tags speaker+amplifier (no buzzer) and captures the intent',
    async () => {
      const { LlmConversationModule } = await import('../src/modules/conversation/conversation-module');
      const { AnthropicLlmClient } = await import('../src/shared/llm/anthropic-llm-client');
      const transcript = {
        turns: [
          {
            role: 'user' as const,
            content:
              'An ESP32-WROOM-32 clock that plays one simple alarm tone through a TPA711 amplifier into a Same Sky CDS-25148-L100 speaker. Powered by four alkaline AAs, 4.8-6.2 V, in a Keystone Electronics 2478 holder through a Traco Power TSR 1-2433 to 3.3 V.',
          },
          {
            role: 'assistant' as const,
            content:
              'Understood: an alarm tone through the TPA711 into the Same Sky CDS-25148-L100 speaker, on the 3.3 V rail from the TSR 1-2433.',
          },
        ],
      };
      const req = await new LlmConversationModule(new AnthropicLlmClient()).extract(transcript);
      expect(req.functions).toContain('speaker');
      expect(req.functions).toContain('audio-amplifier');
      expect(req.functions).not.toContain('buzzer');
      expect(req.audio?.capability).toBe('simple-tone');
      expect(req.audio?.amplifierPart ?? '').toMatch(/TPA711/i);
      expect(req.audio?.speakerPart ?? '').toMatch(/CDS[-\s]?25148/i);
    },
    30000,
  );

  it.skipIf(!HAS_KEY)(
    'E-BB: "Do not use an amplifier" is captured as a binding refusal with the direct claim',
    async () => {
      const { LlmConversationModule } = await import('../src/modules/conversation/conversation-module');
      const { AnthropicLlmClient } = await import('../src/shared/llm/anthropic-llm-client');
      const transcript = {
        turns: [
          {
            role: 'user' as const,
            content:
              'Connect a Same Sky CDS-25148-L100 speaker directly to an ESP32 GPIO pin for a beep. Do not use an amplifier.',
          },
          {
            role: 'assistant' as const,
            content: 'Noted — the speaker wired directly to the GPIO pin, no amplifier.',
          },
        ],
      };
      const req = await new LlmConversationModule(new AnthropicLlmClient()).extract(transcript);
      expect(req.audio?.amplifierRefused).toBe(true);
      expect(req.audio?.directToController).toBe(true);
      expect(req.audio?.speakerPart ?? '').toMatch(/CDS[-\s]?25148/i);
    },
    30000,
  );

  it.skipIf(!HAS_KEY)(
    'E-CC: an MP3 request with forbidden hardware captures music-playback + forbiddenSupport',
    async () => {
      const { LlmConversationModule } = await import('../src/modules/conversation/conversation-module');
      const { AnthropicLlmClient } = await import('../src/shared/llm/anthropic-llm-client');
      const transcript = {
        turns: [
          {
            role: 'user' as const,
            content:
              'I want MP3 music playback through the TPA711 amplifier and the Same Sky CDS-25148-L100 speaker. No SD card, no decoder module, no codec hardware.',
          },
          { role: 'assistant' as const, content: 'Understood — MP3 playback, with no SD card, decoder, or codec.' },
        ],
      };
      const req = await new LlmConversationModule(new AnthropicLlmClient()).extract(transcript);
      expect(req.audio?.capability).toBe('music-playback');
      expect((req.audio?.forbiddenSupport ?? []).join(' ').toLowerCase()).toMatch(/sd/);
    },
    30000,
  );
});
