// @vitest-environment happy-dom
// The audio-output slice at the BROWSER surface (#68/#85 slice 2) — the operator's live-review
// target (item 7 of the brief): a narrow clock configuration on the ESP32-WROOM-32 with the
// verified 4×AA → Keystone 2478 → Traco TSR 1-2433 → 3.3 V power chain plus one simple alarm tone
// through the exact TPA711 amplifier and CDS-25148-L100 speaker.
//
//   VALID: review passes, Confirm and generate is ENABLED, and the Design Result is Ready with the
//   exact amplifier + speaker in the BOM, the audio section (signal path, impedance, supply
//   relationship), the tone-only capability boundary, and the audio not-checked ceiling.
//
//   INCOMPATIBLE: a 12 V rail keeps the audio hardware out (violated), the omission surface names
//   the request, and the result is NOT Ready.
//
//   MUSIC: an MP3/clip request rides notes — visibly unfulfilled beside the tone-only boundary; it
//   is never claimed fulfilled.
// No socket, no key, real router + handlers + eligibility + presentation + screens.

import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { AppShell } from '../src/web/app-shell';
import { buildServerWebAppDependencies } from '../src/web/server/server-runtime';
import type { FetchLike } from '../src/web/server/api-client';
import { route } from '../src/api/server';
import { API_PATHS, initialContinuationState } from '../src/api/contract';
import type { ApiDeps } from '../src/api/handlers';
import { assessGenerationEligibility } from '../src/application/generation-eligibility';
import { MockLlmClient } from '../src/shared/llm/mock-llm-client';
import { LlmConversationModule } from '../src/modules/conversation/conversation-module';
import { ConversationStateMachine } from '../src/modules/conversation/conversation-state-machine';
import { Interviewer } from '../src/modules/conversation/interviewer';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { AUDIO_CAPABILITY_NOTE, AUDIO_NOT_CHECKED_NOTE } from '../src/presentation/honesty';

afterEach(cleanup);

/** The operator's clock-with-alarm-tone shape: the PROVEN power chain + the audio pair. */
const CLOCK_TONE = {
  projectType: 'other',
  mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
  supply: {
    railVolts: 3.3,
    source: 'battery',
    sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.2 },
    sourceHardware: [{ role: 'battery-holder', part: 'Keystone Electronics 2478' }],
    transitions: [{ toVolts: 3.3, via: 'part', part: 'Traco Power TSR 1-2433' }],
  },
  io: { digitalIn: 0, digitalOut: 0, analogIn: 0, pwmOut: 1, i2c: 0, spi: 0, uart: 0 },
  functions: ['speaker', 'audio-amplifier'],
  constraints: [{ kind: 'battery-powered', value: true }],
  notes: 'ESP32 clock with one simple alarm tone through a small speaker.',
};

/** The incompatible shape: the amplifier's documented supply range excludes a 12 V rail. */
const TWELVE_VOLT_TONE = {
  ...CLOCK_TONE,
  supply: { railVolts: 12, source: 'mains-adapter' },
  constraints: [],
  notes: 'A 12 V build asking for the same alarm tone.',
};

/** The music request: notes carry the unrepresentable ask verbatim. */
const MUSIC_REQUEST = {
  ...CLOCK_TONE,
  notes: 'Wants the alarm to play MP3 music clips and songs — recorded-audio playback was requested.',
};

function liveDeps(extracted: unknown): ApiDeps {
  const client = new MockLlmClient({ complete: 'Tell me more.', structured: extracted });
  const conversation = new LlmConversationModule(client);
  const interviewer = new Interviewer(client);
  const stateMachine = new ConversationStateMachine();
  const recommender = new TrivialRecommender();
  const provider = new FixtureComponentSearchProvider();
  return {
    model: 'fake-model-for-tests',
    keyConfigured: true,
    session: {
      nextTurn: (t, m, f) => interviewer.nextTurn(t, m, f),
      judge: (t) => stateMachine.judgeCompletion(t),
      extract: (t, prior) => conversation.extract(t, prior),
      recommend: (r) => recommender.recommend(r, provider),
      eligibility: (r) => assessGenerationEligibility(r, provider),
    },
  };
}

const routedFetch = (deps: ApiDeps): FetchLike => async (path, init) => {
  const body = init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as unknown);
  const result = await route(deps, init?.method ?? 'GET', path, body);
  return { ok: result.status < 400, status: result.status, json: async () => result.body } as Response;
};

async function driveToResult(extracted: unknown) {
  render(
    <AppShell
      deps={buildServerWebAppDependencies({
        fetchFn: routedFetch(liveDeps(extracted)),
        keyConfigured: true,
        model: 'fake-model-for-tests',
      })}
    />,
  );
  fireEvent.change(screen.getByLabelText(/your message/i), { target: { value: 'my clock, as discussed' } });
  fireEvent.click(screen.getByRole('button', { name: /^send$/i }));
  await screen.findByRole('list', { name: /conversation transcript/i });
  fireEvent.click(screen.getByRole('button', { name: /review requirements/i }));
  await screen.findByRole('heading', { name: /requirements review/i });
  const generate = screen.getByRole('button', { name: /confirm and generate/i }) as HTMLButtonElement;
  expect(generate.disabled).toBe(false);
  fireEvent.click(generate);
  await screen.findByRole('heading', { name: /design result/i });
  return screen.getByRole('main');
}

describe('VALID — the clock alarm tone walks through to a Ready design', () => {
  it('Design Result is Ready with the exact pair, the full power chain, AND the application network', async () => {
    const main = await driveToResult(CLOCK_TONE);
    const text = main.textContent ?? '';
    expect(text).toContain('Ready for review');
    for (const mpn of [
      'TPA711',
      'CDS-25148-L100',
      '2478',
      'TSR 1-2433',
      // the datasheet-required application network, each an exact catalog part (consultant correction)
      'CF14JT10K0',
      'CF14JT47K0',
      'FG28X7R1H474KRT00',
      'T350C225K035AT',
      'C315C104M5U5TA',
    ]) {
      expect(text).toContain(mpn);
    }
    expect(text).toMatch(/audio amplifier/i);
    expect(text).toMatch(/speaker/i);
    // deterministic control states are on screen
    expect(text).toMatch(/BTL mode/);
    expect(text).toMatch(/amplifier enabled/i);
  });

  it('shows the signal path, impedance, supply relationship, tone-only boundary, and audio ceiling', async () => {
    const main = await driveToResult(CLOCK_TONE);
    const text = main.textContent ?? '';
    // signal path + verified relationships from the audio section
    expect(text).toMatch(/IN/);
    expect(text).toMatch(/8\s?Ω/);
    expect(text).toMatch(/2\.5.*5\.5\s?V/);
    // the explicit capability boundary and the unchecked dimensions
    expect(text).toContain(AUDIO_CAPABILITY_NOTE);
    expect(text).toContain(AUDIO_NOT_CHECKED_NOTE);
    // loudness/fidelity are never presented as verified
    expect(text.toLowerCase()).not.toContain('medium loudness');
  });
});

describe('INCOMPATIBLE — a 12 V rail keeps the audio hardware out and the result is not Ready', () => {
  it('discloses the omission; no amplifier or speaker in the BOM; not Ready', async () => {
    const main = await driveToResult(TWELVE_VOLT_TONE);
    const text = main.textContent ?? '';
    expect(text).not.toContain('Ready for review');
    // The parts table carries NO audio hardware — the disclosure lines legitimately NAME the
    // amplifier (the violated reason must say which part and which documented range), so the
    // not-placed assertion targets the Selected-parts cells, not the whole screen.
    expect(within(main).queryByRole('cell', { name: 'TPA711' })).toBeNull();
    expect(within(main).queryByRole('cell', { name: 'CDS-25148-L100' })).toBeNull();
    expect(text).toMatch(/speaker \(function\)/i);
    expect(text).toMatch(/cannot work/i);
    // the violated reason names the documented supply range it contradicts
    expect(text).toMatch(/12\s?V.*2\.5-5\.5\s?V/);
  });
});

/** Operator TEST B: the direct-connection request, amplifier explicitly refused. */
const DIRECT_SPEAKER_B = {
  projectType: 'other',
  mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
  supply: { railVolts: 3.3, source: 'usb' },
  io: { digitalIn: 0, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 },
  functions: ['speaker'],
  audio: {
    capability: 'simple-tone',
    speakerPart: 'Same Sky CDS-25148-L100',
    directToController: true,
    amplifierRefused: true,
  },
  constraints: [],
  notes: 'Same Sky CDS-25148-L100 speaker connected directly to an ESP32 GPIO pin. Do not use an amplifier.',
};

/** Operator TEST C: MP3 playback, support hardware forbidden, power unspecified. */
const MP3_FORBIDDEN_C = {
  projectType: 'audio',
  mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
  supply: { railVolts: 0, source: 'unspecified' },
  io: { digitalIn: 0, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 },
  functions: ['speaker', 'audio-amplifier'],
  audio: {
    capability: 'music-playback',
    speakerPart: 'Same Sky CDS-25148-L100',
    amplifierPart: 'TPA711',
    forbiddenSupport: ['SD card', 'MP3 decoder', 'codec'],
  },
  constraints: [],
  notes: 'MP3 music playback through the amplifier and speaker; no SD card, no decoder, no codec hardware.',
};

async function driveToReview(extracted: unknown) {
  render(
    <AppShell
      deps={buildServerWebAppDependencies({
        fetchFn: routedFetch(liveDeps(extracted)),
        keyConfigured: true,
        model: 'fake-model-for-tests',
      })}
    />,
  );
  fireEvent.change(screen.getByLabelText(/your message/i), { target: { value: 'my project, as discussed' } });
  fireEvent.click(screen.getByRole('button', { name: /^send$/i }));
  await screen.findByRole('list', { name: /conversation transcript/i });
  fireEvent.click(screen.getByRole('button', { name: /review requirements/i }));
  await screen.findByRole('heading', { name: /requirements review/i });
}

describe('TEST B at the browser — the refused amplifier blocks; nothing is invented', () => {
  it('review shows the design-incompatible direct-drive violation and DISABLES Confirm and generate', async () => {
    await driveToReview(DIRECT_SPEAKER_B);
    const generate = screen.getByRole('button', { name: /confirm and generate/i }) as HTMLButtonElement;
    expect(generate.disabled).toBe(true);
    const unresolved = screen.getByRole('list', { name: /unresolved items/i });
    expect(unresolved.textContent).toMatch(/cannot directly drive/i);
    expect(unresolved.textContent).toContain('CDS-25148-L100');
    // no invented amplifier anywhere on the review screen
    expect(screen.getByRole('main').textContent).not.toContain('TPA711');
    // clicking the disabled control creates no design
    fireEvent.click(generate);
    expect(screen.queryByRole('heading', { name: /design result/i })).toBeNull();
  });

  it('POST /api/generate refuses server-side with the typed generation-blocked code', async () => {
    const gate = await route(liveDeps(DIRECT_SPEAKER_B), 'POST', API_PATHS.generate, {
      requirements: DIRECT_SPEAKER_B,
      state: initialContinuationState(),
    });
    expect(gate.status).toBe(409);
    expect(gate.body).toMatchObject({ ok: false, error: { code: 'generation-blocked' } });
    expect(gate.body).not.toHaveProperty('design');
  });
});

describe('TEST C at the browser — every distinct root cause is visible at once', () => {
  it('shows missing power AND the capability gap AND the forbidden-hardware incompatibility', async () => {
    await driveToReview(MP3_FORBIDDEN_C);
    const generate = screen.getByRole('button', { name: /confirm and generate/i }) as HTMLButtonElement;
    expect(generate.disabled).toBe(true);
    const text = screen.getByRole('list', { name: /unresolved items/i }).textContent ?? '';
    expect(text).toMatch(/power source not specified/i); // missing power…
    expect(text).toMatch(/physical output stage/i); // …the unsupported capability…
    expect(text).toMatch(/SD card/); // …and the forbidden-support incompatibility
    expect(text).toMatch(/simple tones/i); // the remediation direction
  });
});

describe('MUSIC — a recorded-audio request stays visibly unfulfilled beside the boundary', () => {
  it('the notes carry the request verbatim and the tone-only boundary is on screen', async () => {
    const main = await driveToResult(MUSIC_REQUEST);
    const text = main.textContent ?? '';
    expect(text).toContain('MP3 music clips');
    expect(text).toContain(AUDIO_CAPABILITY_NOTE);
    expect(text.toLowerCase()).not.toMatch(/music.*(fulfilled|supported|verified)/);
  });
});
