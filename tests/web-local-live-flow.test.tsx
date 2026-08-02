// @vitest-environment happy-dom
// The LOCAL-LIVE end-to-end flow (Phase 1 local runtime bridge), wired all the way through and still
// fully deterministic: React shell → server-backed WebAppDependencies → ApiClient → an INJECTED fetch
// that routes straight into the REAL server router → the REAL handlers → the REAL conversation module
// driven by a fake LLM client → the REAL TrivialRecommender over the fixture catalog → the canonical
// presentation models → back onto the screen.
//
// No socket is opened, no network call is made and no credential exists anywhere in this file. What is
// exercised is everything BETWEEN those two ends — which is exactly where a bridge can be wrong.
//
// The four properties that matter most here:
//   1. a real multi-turn conversation reaches Requirements Review from browser-carried state alone;
//   2. generation is EXPLICIT — reaching review never produces a design by itself;
//   3. an unavailable server produces an honest local-live error and the transcript SURVIVES;
//   4. the offline demonstration NEVER silently replaces local-live.

import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup, waitFor } from '@testing-library/react';
import { AppShell } from '../src/web/app-shell';
import { buildServerWebAppDependencies, loadServerCapabilities } from '../src/web/server/server-runtime';
import { StartupErrorScreen } from '../src/web/screens/startup-error-screen';
import type { FetchLike } from '../src/web/server/api-client';
import { route } from '../src/api/server';
import type { ApiDeps } from '../src/api/handlers';
import { API_PATHS } from '../src/api/contract';
import { MockLlmClient } from '../src/shared/llm/mock-llm-client';
import { LlmConversationModule } from '../src/modules/conversation/conversation-module';
import { ConversationStateMachine } from '../src/modules/conversation/conversation-state-machine';
import { Interviewer } from '../src/modules/conversation/interviewer';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { assessGenerationEligibility } from '../src/application/generation-eligibility';
import { POWER_WITHHELD_HEADING, UNVERIFIED_SUGGESTION } from '../src/presentation/honesty';
import { OFFLINE_DEMO_BANNER_PREFIX } from '../src/web/ui-copy';

afterEach(cleanup);

// The scripted-but-REAL stack: a fake LLM client behind the production conversation module, the
// production recommender, and the fixture catalog — the same wiring runtime-deps.ts performs with a
// live client.
const EXTRACTED = {
  projectType: 'sensor-logger',
  mcu: { family: 'atmega328-arduino' },
  supply: { railVolts: 5, source: 'usb' },
  io: { digitalIn: 1, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 1 },
  functions: ['gps', 'button'],
  functionCounts: { gps: 1, button: 1 },
  constraints: [],
  notes: 'Bike GPS tracker with a button on an Arduino Uno.',
};

function liveDeps(over: Partial<ApiDeps> = {}): ApiDeps {
  const client = new MockLlmClient({
    complete: 'What board are you using, and how is it powered?',
    structured: EXTRACTED,
  });
  const conversation = new LlmConversationModule(client);
  const interviewer = new Interviewer(client);
  const stateMachine = new ConversationStateMachine();
  const recommender = new TrivialRecommender();
  const provider = new FixtureComponentSearchProvider();
  return {
    model: 'fake-model-for-tests',
    keyConfigured: true,
    session: {
      nextTurn: (transcript, missing, extractionFailed) =>
        interviewer.nextTurn(transcript, missing, extractionFailed),
      judge: (transcript) => stateMachine.judgeCompletion(transcript),
      extract: (transcript, priorInvalidTags) => conversation.extract(transcript, priorInvalidTags),
      recommend: (requirements) => recommender.recommend(requirements, provider),
      eligibility: (requirements) => assessGenerationEligibility(requirements, provider),
    },
    ...over,
  };
}

/** An injected fetch that hands the request to the REAL router instead of a socket. */
function routedFetch(deps: ApiDeps, calls: string[] = []): FetchLike {
  return async (path, init) => {
    calls.push(path);
    const method = init?.method ?? 'GET';
    const body = init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as unknown);
    const result = await route(deps, method, path, body);
    return {
      ok: result.status < 400,
      status: result.status,
      json: async () => result.body,
    } as Response;
  };
}

const shellFor = (fetchFn: FetchLike, keyConfigured = true) =>
  render(
    <AppShell
      deps={buildServerWebAppDependencies({ fetchFn, keyConfigured, model: 'fake-model-for-tests' })}
    />,
  );

describe('local-live end-to-end (fake LLM, fixture catalog, no socket)', () => {
  it('labels the runtime as the local live engine with its model — never as a demonstration', () => {
    shellFor(routedFetch(liveDeps()));
    expect(screen.getByText(/Local live engine — model fake-model-for-tests/)).toBeTruthy();
    expect(screen.queryByText(new RegExp(OFFLINE_DEMO_BANNER_PREFIX))).toBeNull();
  });

  it('accepts free-form input — the live runtime declares and honours free-form support', async () => {
    shellFor(routedFetch(liveDeps()));
    const input = screen.getByLabelText(/your message/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'I want a bike GPS tracker with a button' } });
    fireEvent.click(screen.getByRole('button', { name: /^send$/i }));
    const transcript = await screen.findByRole('list', { name: /conversation transcript/i });
    expect(within(transcript).getByText(/bike GPS tracker with a button/)).toBeTruthy();
    // The assistant's reply came from the server round trip, not from a script in the page.
    expect(await within(transcript).findByText(/What board are you using/)).toBeTruthy();
  });

  it('a multi-turn conversation reaches Requirements Review from carried state alone', async () => {
    const calls: string[] = [];
    shellFor(routedFetch(liveDeps(), calls));
    const input = () => screen.getByLabelText(/your message/i) as HTMLInputElement;

    for (const message of ['I want a bike GPS tracker', 'An Arduino Uno on USB power', 'One button too']) {
      fireEvent.change(input(), { target: { value: message } });
      fireEvent.click(screen.getByRole('button', { name: /^send$/i }));
      await waitFor(() => expect(input().disabled).toBe(false));
    }

    const transcript = await screen.findByRole('list', { name: /conversation transcript/i });
    // three user turns + three assistant replies, all carried in the browser
    expect(within(transcript).getAllByText(/^You$/)).toHaveLength(3);
    expect(within(transcript).getAllByText(/^Fabricius$/)).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: /review requirements/i }));
    await screen.findByRole('heading', { name: /requirements review/i });

    // The SERVER composed the review model — the novice labels are there, derived nowhere in the page.
    const understood = screen.getByRole('region', { name: /what fabricius understood/i });
    expect(understood.textContent).toMatch(/Sensing \/ data logging/);
    expect(understood.textContent).toMatch(/Arduino Uno-class board/);
    expect(calls.filter((c) => c === API_PATHS.turn)).toHaveLength(3);
    expect(calls).toContain(API_PATHS.extract);
  });

  it('generation is EXPLICIT: reaching review never generates, the button does', async () => {
    const calls: string[] = [];
    shellFor(routedFetch(liveDeps(), calls));
    fireEvent.change(screen.getByLabelText(/your message/i), { target: { value: 'bike tracker' } });
    fireEvent.click(screen.getByRole('button', { name: /^send$/i }));
    await screen.findByRole('list', { name: /conversation transcript/i });
    fireEvent.click(screen.getByRole('button', { name: /review requirements/i }));
    await screen.findByRole('heading', { name: /requirements review/i });

    // Extraction completed; NOTHING was generated.
    expect(calls).not.toContain(API_PATHS.generate);
    expect(screen.queryByRole('heading', { name: /design result/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /confirm and generate/i }));
    await screen.findByRole('heading', { name: /design result/i });
    expect(calls).toContain(API_PATHS.generate);

    // The canonical design model arrived composed, with its honesty surfaces intact.
    expect(screen.getByText(new RegExp(UNVERIFIED_SUGGESTION.slice(0, 30)))).toBeTruthy();
    // The real NEO-6M-on-5V tie is withheld by the real recommender, and it reaches the screen.
    expect(screen.getAllByText(new RegExp(POWER_WITHHELD_HEADING)).length).toBeGreaterThan(0);
  });
});

describe('honest failure states', () => {
  it('an unavailable API server produces an honest local-live startup error, not a demo', async () => {
    const dead: FetchLike = () => Promise.reject(new TypeError('Failed to fetch'));
    const caps = await loadServerCapabilities(dead);
    expect(caps.ok).toBe(false);
    render(
      <StartupErrorScreen
        code={caps.ok === false ? caps.code : ''}
        detail={caps.ok === false ? caps.message : ''}
        onRetry={() => undefined}
      />,
    );
    expect(screen.getByRole('heading', { name: /local live engine unavailable/i })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/not responding/i);
    expect(screen.getAllByText(/npm run web:live/).length).toBeGreaterThan(0);
    // The demonstration is never offered as a substitute for the operator's real project.
    expect(screen.queryByText(new RegExp(OFFLINE_DEMO_BANNER_PREFIX))).toBeNull();
    expect(screen.getByRole('button', { name: /try again/i })).toBeTruthy();
  });

  it('a keyless server states the missing key and DISABLES the conversation instead of pretending', async () => {
    // Corrected after the operator's no-key review: the interface must not offer work the runtime
    // cannot do. The full no-key detail lives in tests/web-no-key-ux.test.tsx.
    const keyless: ApiDeps = { model: 'fake-model-for-tests', keyConfigured: false };
    shellFor(routedFetch(keyless), false);
    expect(screen.getByText(/has no provider key configured/i)).toBeTruthy();
    const send = screen.getByRole('button', { name: /^send$/i }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText(/your message/i), { target: { value: 'hello' } });
    fireEvent.submit(screen.getByLabelText(/your message/i).closest('form') as HTMLFormElement);
    await Promise.resolve();
    // Nothing was said on the operator's behalf, and nothing was fabricated in reply.
    expect(screen.queryByRole('list', { name: /conversation transcript/i })).toBeNull();
    expect(screen.queryByText(/What board are you using/)).toBeNull();
    // The typed text is still theirs.
    expect((screen.getByLabelText(/your message/i) as HTMLInputElement).value).toBe('hello');
  });

  it('the transcript SURVIVES a retryable server failure, and the failure is never called a success', async () => {
    // Healthy for the conversation, then unreachable for extraction.
    const deps = liveDeps();
    let extractionWorks = false;
    const flaky: FetchLike = async (path, init) => {
      if (path === API_PATHS.extract && !extractionWorks) throw new TypeError('Failed to fetch');
      return routedFetch(deps)(path, init);
    };
    shellFor(flaky);

    fireEvent.change(screen.getByLabelText(/your message/i), { target: { value: 'a bike GPS tracker' } });
    fireEvent.click(screen.getByRole('button', { name: /^send$/i }));
    const transcript = await screen.findByRole('list', { name: /conversation transcript/i });
    expect(within(transcript).getByText(/a bike GPS tracker/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /review requirements/i }));
    expect(await screen.findByText(/local API server is not responding/i)).toBeTruthy();
    // Nothing claims success, and no review screen appeared.
    expect(screen.queryByRole('heading', { name: /requirements review/i })).toBeNull();
    expect(screen.getByText(/Your conversation is still here/)).toBeTruthy();
    // The conversation is intact and the operator can retry.
    expect(within(screen.getByRole('list', { name: /conversation transcript/i })).getByText(/a bike GPS tracker/)).toBeTruthy();

    extractionWorks = true;
    fireEvent.click(screen.getByRole('button', { name: /review requirements/i }));
    await screen.findByRole('heading', { name: /requirements review/i });
  });
});
