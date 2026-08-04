// @vitest-environment happy-dom
// The generation-eligibility preflight at the BROWSER surface (operator finding, fourth pass): the
// correctly-captured four-AA/ESP32 conversation must now show its power facts on Requirements Review
// — chemistry, cell count, bounded range, the claimed conversion marked unverified — with the exact
// blocker in novice language, Confirm and generate DISABLED, and no path to a Design Result. The
// catalog-proven Pico control walks through to a design. No socket, no key, real router + handlers.

// INTENT SHIFT (operator live review of PR #93): part-specific voltage limits now
// require EXACT identity — a family alone never resolves a module. This scenario has
// always been about this exact board, so it names it; family-only cases are covered
// by tests/power-exact-identity.test.ts.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { AppShell } from '../src/web/app-shell';
import { buildServerWebAppDependencies } from '../src/web/server/server-runtime';
import type { FetchLike } from '../src/web/server/api-client';
import { route } from '../src/api/server';
import type { ApiDeps } from '../src/api/handlers';
import { assessGenerationEligibility } from '../src/application/generation-eligibility';
import { MockLlmClient } from '../src/shared/llm/mock-llm-client';
import { LlmConversationModule } from '../src/modules/conversation/conversation-module';
import { ConversationStateMachine } from '../src/modules/conversation/conversation-state-machine';
import { Interviewer } from '../src/modules/conversation/interviewer';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';

afterEach(cleanup);

// The exact captured shape — extraction did its job this time.
const ESP_FOUR_AA = {
  projectType: 'other',
  mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
  supply: {
    railVolts: 3.3,
    source: 'battery',
    sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.5, maxVolts: 6.0 },
    transitions: [{ toVolts: 3.3, via: 'board-intrinsic' }],
  },
  io: { digitalIn: 1, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 },
  functions: ['button'],
  constraints: [{ kind: 'battery-powered', value: true }],
  notes: 'ESP32 clock, four alkaline AAs, roughly 4.5-6 V, onboard regulator claimed.',
};

const PICO_BOUNDED = {
  ...ESP_FOUR_AA,
  mcu: { family: 'rp2040', part: 'RASPBERRY-PI-PICO' },
  supply: {
    railVolts: 3.3,
    source: 'battery',
    sourceVolts: { chemistry: 'alkaline', cellCount: 3 },
    transitions: [{ toVolts: 3.3, via: 'board-intrinsic', inputPath: 'VSYS' }],
  },
  notes: 'Pico on three alkaline AAs.',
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

describe('the captured power facts are VISIBLE on Requirements Review', () => {
  it('shows chemistry, cell count, bounded range, the claimed mechanism, and its unverified status', async () => {
    await driveToReview(ESP_FOUR_AA);
    const power = screen.getByRole('region', { name: /power details/i });
    const text = power.textContent ?? '';
    expect(text).toMatch(/alkaline/i);
    expect(text).toMatch(/4\s*[×x]\s*alkaline|cell count:?\s*4|4 cells/i);
    expect(text).toMatch(/4\.5/);
    expect(text).toMatch(/6\s*V|6V|\b6\b/);
    // Intent-shift (operator Test B, flagged): the mechanism label no longer asserts a regulator —
    // 'board-intrinsic' also covers a direct feed into a named board pin the person insisted on.
    expect(text).toMatch(/board's own power input/i);
    expect(text).toMatch(/3\.3/);
    expect(text).toMatch(/not .*verified|unverified/i);
  });

  it('shows the exact blocker in novice language and DISABLES Confirm and generate', async () => {
    await driveToReview(ESP_FOUR_AA);
    const generate = screen.getByRole('button', { name: /confirm and generate/i }) as HTMLButtonElement;
    expect(generate.disabled).toBe(true);
    const unresolved = screen.getByRole('list', { name: /unresolved items/i });
    // intent-shift (flagged): the modeled VDD path upgrades this to the proven violation wording
    expect(unresolved.textContent).toMatch(/accepts at most 3\.6\s?V/i);
    expect(unresolved.textContent).toContain('ESP32-WROOM-32');
    // clicking the disabled control creates no design and no route
    fireEvent.click(generate);
    expect(screen.queryByRole('heading', { name: /design result/i })).toBeNull();
  });
});

describe('the catalog-proven control walks through to a design', () => {
  it('Pico + bounded 3×AA + modeled VSYS path: review passes and generation succeeds', async () => {
    await driveToReview(PICO_BOUNDED);
    const generate = screen.getByRole('button', { name: /confirm and generate/i }) as HTMLButtonElement;
    expect(generate.disabled).toBe(false);
    // the power facts are still displayed — visibility is not only for failures
    expect((screen.getByRole('region', { name: /power details/i }).textContent ?? '')).toMatch(/alkaline/i);
    fireEvent.click(generate);
    await screen.findByRole('heading', { name: /design result/i });
    expect(within(screen.getByRole('main')).queryByText(/battery-feasible/)).toBeNull();
  });
});
