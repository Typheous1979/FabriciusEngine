// @vitest-environment happy-dom
// The operator's two live tests at the BROWSER surface (PR #90 live review findings).
//
// TEST A: the fully-named valid path — ESP32-WROOM-32, four alkaline AAs bounded 4.8–6.2 V, the
// Keystone Electronics 2478 holder, the Traco Power TSR 1-2433 regulator, 3.3 V out. Requirements
// Review must display the BOUNDED RANGE (4.8–6.2 V → 3.3 V, never the 5.5 V midpoint), the resolved
// holder and regulator, ENABLE Confirm and generate, and walk through to a Ready Design Result whose
// BOM carries exactly the named parts.
//
// TEST B: the explicit direct-connection request ("do not use a regulator") — review blocks with the
// PROVEN VDD violation (design-incompatible remediation), Confirm and generate stays disabled, POST
// /api/generate refuses, and no converter is invented anywhere.
// No socket, no key, real router + handlers + eligibility + review model + screens.

import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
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

afterEach(cleanup);

/** TEST A extraction — the operator's root-cause-correct shape: the holder is SOURCE HARDWARE
 *  (supply.sourceHardware), the converter claim names no input pin (the person named none — the
 *  uniquely-modeled VIN resolves deterministically), and the midpoint fromVolts an extraction may
 *  add must never displace the range on screen. */
const TEST_A = {
  projectType: 'other',
  mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
  supply: {
    railVolts: 3.3,
    source: 'battery',
    sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.2 },
    sourceHardware: [{ role: 'battery-holder', part: 'Keystone Electronics 2478' }],
    transitions: [{ fromVolts: 5.5, toVolts: 3.3, via: 'part', part: 'Traco Power TSR 1-2433' }],
  },
  io: { digitalIn: 1, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 },
  functions: ['button'],
  constraints: [{ kind: 'battery-powered', value: true }],
  notes: 'ESP32-WROOM-32, four alkaline AAs 4.8-6.2 V, Keystone 2478 holder, Traco TSR 1-2433 to 3.3 V.',
};

/** TEST B extraction — the direct source→VDD claim, the regulator explicitly refused. */
const TEST_B = {
  ...TEST_A,
  supply: {
    railVolts: 3.3,
    source: 'battery',
    sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.2 },
    transitions: [{ fromVolts: 6, toVolts: 3.3, via: 'board-intrinsic', inputPath: 'VDD' }],
  },
  notes: 'Four alkaline AAs 4.8-6.2 V wired directly to ESP32-WROOM-32 VDD; no regulator by request.',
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

describe('TEST A — the valid named path walks through', () => {
  it('review shows 4.8–6.2 V → 3.3 V (never the 5.5 V midpoint) and the resolved holder + regulator', async () => {
    await driveToReview(TEST_A);
    const power = screen.getByRole('region', { name: /power details/i });
    const text = power.textContent ?? '';
    expect(text).toMatch(/4\.8–6\.2 V → 3\.3 V/);
    expect(text).not.toMatch(/5\.5 V →/);
    expect(text).toContain('Traco Power TSR 1-2433');
    // the RESOLVED catalog identities, from the eligibility layer
    expect(text).toContain('Keystone Electronics 2478');
    expect(text).toMatch(/battery holder/i);
    expect(text).toMatch(/voltage regulator/i);
  });

  it('review displays the full power chain: source → holder → regulator VIN → rail (operator format)', async () => {
    await driveToReview(TEST_A);
    const power = screen.getByRole('region', { name: /power details/i });
    expect(power.textContent).toMatch(
      /4\.8–6\.2 V source → Keystone Electronics 2478 holder → Traco Power TSR 1-2433 VIN → 3\.3 V rail/,
    );
  });

  it('Confirm and generate is ENABLED and produces a Ready design with exactly the named parts', async () => {
    await driveToReview(TEST_A);
    const generate = screen.getByRole('button', { name: /confirm and generate/i }) as HTMLButtonElement;
    expect(generate.disabled).toBe(false);
    fireEvent.click(generate);
    await screen.findByRole('heading', { name: /design result/i });
    const main = screen.getByRole('main');
    expect(main.textContent).toContain('2478');
    expect(main.textContent).toContain('TSR 1-2433');
    // voltage compatibility is never presented as current/thermal/battery-life sufficiency
    expect(main.textContent).toMatch(/voltage compatibility only/i);
  });
});

describe('TEST B — the refused regulator never appears; the direct claim blocks as design-incompatible', () => {
  it('review blocks with the proven VDD violation and the arrangement-must-change remediation', async () => {
    await driveToReview(TEST_B);
    const generate = screen.getByRole('button', { name: /confirm and generate/i }) as HTMLButtonElement;
    expect(generate.disabled).toBe(true);
    const unresolved = screen.getByRole('list', { name: /unresolved items/i });
    expect(unresolved.textContent).toMatch(/6\.2V.*3\.6V|accepts at most 3\.6\s?V/i);
    expect(unresolved.textContent).toMatch(/cannot work as described/i);
    // no invented converter anywhere on the review screen
    expect(screen.getByRole('main').textContent).not.toContain('TSR 1-2433');
    fireEvent.click(generate);
    expect(screen.queryByRole('heading', { name: /design result/i })).toBeNull();
  });

  it('POST /api/generate refuses server-side with the typed generation-blocked code', async () => {
    const gate = await route(liveDeps(TEST_B), 'POST', API_PATHS.generate, {
      requirements: TEST_B,
      state: initialContinuationState(),
    });
    expect(gate.status).toBe(409);
    expect(gate.body).toMatchObject({ ok: false, error: { code: 'generation-blocked' } });
    expect(gate.body).not.toHaveProperty('design');
  });
});
