// @vitest-environment happy-dom
// The three operator-review blockers, proven at the BROWSER surface (shell → server runtime → real
// router → real handlers, injected fetch, no socket, no key):
//   1. completion handoff — the ready conversation shows the neutral authored message, emphasizes
//      Review requirements, and never renders "generate it" or "/done";
//   2. scaffolding leak — the exact leaked string can never reach the rendered transcript: it fails
//      the turn honestly (pending kept, retryable) instead of being displayed;
//   3. power gate — the live ESP32/four-AA conversation whose extraction OMITS the power fields
//      blocks Requirements Review (reason shown, Confirm and generate disabled) and the direct
//      generate endpoint refuses the same state; the demo stays untouched.

import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup, waitFor } from '@testing-library/react';
import { AppShell } from '../src/web/app-shell';
import { buildServerWebAppDependencies } from '../src/web/server/server-runtime';
import type { FetchLike } from '../src/web/server/api-client';
import { route } from '../src/api/server';
import type { ApiDeps, ApiSessionDeps } from '../src/api/handlers';
import { API_PATHS, initialContinuationState } from '../src/api/contract';
import { READY_FOR_REVIEW_MESSAGE } from '../src/modules/conversation/completion-judgment';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { requirementsReviewModel } from '../src/presentation/presentation-model';
import { assessGenerationEligibility } from '../src/application/generation-eligibility';
import { applyRequirementsDefaults, DEFAULT_IO, type Requirements } from '../src/shared/models';

afterEach(cleanup);

const LEAKED = "user: same power supply Write the assistant's next message:";

// The live defect shape: the conversation established four alkaline AAs at ~4.8–6.3 V and a claimed
// onboard conversion — and extraction dropped ALL of it, keeping only "battery, 3.3 V".
const OMITTED_POWER: Partial<Requirements> = {
  projectType: 'other',
  mcu: { family: 'esp32' },
  supply: { railVolts: 3.3, source: 'battery' },
  io: { ...DEFAULT_IO, digitalIn: 1 },
  functions: ['button'],
  constraints: [{ kind: 'battery-powered', value: true }],
  notes: 'ESP32 clock on four alkaline AA cells (~4.8-6.3 V), onboard regulator claimed.',
};

function liveDeps(over: Partial<ApiSessionDeps> = {}): ApiDeps {
  const recommender = new TrivialRecommender();
  const provider = new FixtureComponentSearchProvider();
  return {
    model: 'fake-model-for-tests',
    keyConfigured: true,
    session: {
      nextTurn: async () => 'Which board are you using?',
      judge: async () => ({ done: false, sufficient: false }),
      extract: async () => applyRequirementsDefaults(OMITTED_POWER),
      recommend: (r) => recommender.recommend(r, provider),
      eligibility: (r) => assessGenerationEligibility(r, provider),
      ...over,
    },
  };
}

const routedFetch = (deps: ApiDeps): FetchLike => async (path, init) => {
  const body = init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as unknown);
  const result = await route(deps, init?.method ?? 'GET', path, body);
  return { ok: result.status < 400, status: result.status, json: async () => result.body } as Response;
};

const shellFor = (deps: ApiDeps) =>
  render(
    <AppShell
      deps={buildServerWebAppDependencies({
        fetchFn: routedFetch(deps),
        keyConfigured: true,
        model: 'fake-model-for-tests',
      })}
    />,
  );

const say = async (text: string) => {
  fireEvent.change(screen.getByLabelText(/your message/i), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: /^send$/i }));
  await screen.findByRole('list', { name: /conversation transcript/i });
};

describe('blocker 1 — completion handoff in the browser', () => {
  it('renders the neutral ready message, never a typed command, and emphasizes Review requirements', async () => {
    shellFor(liveDeps({ judge: async () => ({ done: true, sufficient: true }) }));
    await say('That is everything — same power supply for both.');

    const transcript = screen.getByRole('list', { name: /conversation transcript/i });
    expect(within(transcript).getByText(READY_FOR_REVIEW_MESSAGE)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/generate it/);
    expect(document.body.textContent).not.toContain('/done');

    const review = screen.getByRole('button', { name: /review requirements/i });
    expect((review as HTMLButtonElement).disabled).toBe(false);
    expect(review.getAttribute('data-variant')).toBe('primary'); // visually emphasized
  });

  it('reaching review needs NO extra user message or provider turn — one click from ready', async () => {
    const deps = liveDeps({ judge: async () => ({ done: true, sufficient: true }) });
    shellFor(deps);
    await say('done — same power supply');
    fireEvent.click(screen.getByRole('button', { name: /review requirements/i }));
    await screen.findByRole('heading', { name: /requirements review/i });
  });
});

describe('blocker 2 — the leaked scaffolding cannot reach the rendered transcript', () => {
  it('a scaffolded reply fails the turn honestly: pending kept + retryable, transcript clean', async () => {
    shellFor(liveDeps({ nextTurn: async () => LEAKED }));
    fireEvent.change(screen.getByLabelText(/your message/i), { target: { value: 'same power supply' } });
    fireEvent.click(screen.getByRole('button', { name: /^send$/i }));

    await waitFor(() =>
      expect(screen.getByTestId('pending-turn').getAttribute('data-status')).toBe('failed'),
    );
    const bubble = screen.getByTestId('pending-turn');
    expect(bubble.textContent).toContain('same power supply'); // the operator's text survives
    expect(bubble.textContent).toMatch(/model returned something|could not use/i); // honest provider error
    expect(within(bubble).getByRole('button', { name: /retry/i })).toBeTruthy();

    // the leak is nowhere: no committed transcript, and the scaffold string is not rendered anywhere
    expect(screen.queryByRole('list', { name: /conversation transcript/i })).toBeNull();
    expect(document.body.textContent).not.toContain("Write the assistant's next message");
  });
});

describe('blocker 3 — the omitted-power extraction blocks review and generation', () => {
  it('Requirements Review shows the blocking reason and disables Confirm and generate', async () => {
    shellFor(liveDeps());
    await say('An ESP32 clock on four alkaline AA batteries, about 4.8 to 6.3 volts');
    fireEvent.click(screen.getByRole('button', { name: /review requirements/i }));
    await screen.findByRole('heading', { name: /requirements review/i });

    const generate = screen.getByRole('button', { name: /confirm and generate/i }) as HTMLButtonElement;
    expect(generate.disabled).toBe(true);
    const reason = screen.getByText(/generation is blocked/i).textContent ?? '';
    expect(reason).toMatch(/battery voltage range|chemistry and cell count/i);
    expect(document.body.textContent).not.toContain('battery-feasible');
  });

  it('POST /api/generate refuses the same blocked state — no Design Result from a blocked review', async () => {
    const requirements = applyRequirementsDefaults(OMITTED_POWER);
    const gate = await route(liveDeps(), 'POST', API_PATHS.generate, {
      requirements,
      state: initialContinuationState(),
    });
    expect(gate.status).toBe(409);
    expect(gate.body).toMatchObject({ ok: false, error: { code: 'generation-blocked' } });
    expect((gate.body as { error: { message: string } }).error.message).toMatch(/battery|range|power/i);
    expect(gate.body).not.toHaveProperty('design');
  });

  it('the review model itself carries the incompleteness — battery + rail without a bounded source blocks', () => {
    const model = requirementsReviewModel(applyRequirementsDefaults(OMITTED_POWER));
    expect(model.blocking).toBe(true);
    expect(model.unresolved.join(' ')).toMatch(/battery voltage range/i);
  });

  it('the CORRECTED extraction (bounded chemistry + transition claim) passes review', () => {
    const corrected = applyRequirementsDefaults({
      ...OMITTED_POWER,
      supply: {
        railVolts: 3.3,
        source: 'battery',
        sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.3 },
        transitions: [{ toVolts: 3.3, via: 'board-intrinsic' }],
      },
    });
    const model = requirementsReviewModel(corrected);
    expect(model.blocking).toBe(false);
  });
});
