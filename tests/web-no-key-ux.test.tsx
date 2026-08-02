// @vitest-environment happy-dom
// The NO-KEY UX correction (operator no-key browser review of PR #82). The runtime was identified
// correctly and the demonstration did not activate — but the controls still ACCEPTED work that could
// never happen: Send and Review requirements stayed enabled, a user message landed in the transcript
// although no provider call ran, and the no-key explanation was printed twice.
//
// A control that accepts an action it cannot perform is a lie told by an enabled button. These tests
// pin the corrected contract:
//   - keyConfigured:false disables both controls immediately, with ONE concise reason beside them;
//   - a blocked action makes NO request, appends NOTHING, moves no screen, changes no carried state;
//   - the typed text survives as an unsent draft;
//   - a STALE capability (server says no-api-key after the page believed a key existed) is equally
//     non-destructive — the draft and the transcript survive and nothing fabricated is appended;
//   - a configured live runtime and the offline demonstration are untouched.

import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, within, cleanup, waitFor } from '@testing-library/react';
import { AppShell } from '../src/web/app-shell';
import { buildServerWebAppDependencies } from '../src/web/server/server-runtime';
import { buildDemoWebAppDependencies } from '../src/web/demo/demo-runtime';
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
import { LIVE_NO_KEY_CONTROL_REASON, LIVE_NO_KEY_NOTICE } from '../src/web/ui-copy';

afterEach(cleanup);

const DRAFT = 'I want a bike GPS tracker with a button';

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

function liveDeps(): ApiDeps {
  const client = new MockLlmClient({ complete: 'What board are you using?', structured: EXTRACTED });
  const recommender = new TrivialRecommender();
  const provider = new FixtureComponentSearchProvider();
  const conversation = new LlmConversationModule(client);
  const interviewer = new Interviewer(client);
  const stateMachine = new ConversationStateMachine();
  return {
    model: 'fake-model-for-tests',
    keyConfigured: true,
    session: {
      nextTurn: (t, missing, failed) => interviewer.nextTurn(t, missing, failed),
      judge: (t) => stateMachine.judgeCompletion(t),
      extract: (t, prior) => conversation.extract(t, prior),
      recommend: (r) => recommender.recommend(r, provider),
      eligibility: (r) => assessGenerationEligibility(r, provider),
    },
  };
}

/** An injected fetch straight into the REAL router — and a spy on every call that is made. */
function routedFetch(deps: ApiDeps) {
  const fetchFn = vi.fn<FetchLike>(async (path, init) => {
    const result = await route(deps, init?.method ?? 'GET', path, init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as unknown));
    return { ok: result.status < 400, status: result.status, json: async () => result.body } as Response;
  });
  return fetchFn;
}

const shellFor = (fetchFn: FetchLike, keyConfigured: boolean) =>
  render(
    <AppShell deps={buildServerWebAppDependencies({ fetchFn, keyConfigured, model: 'fake-model-for-tests' })} />,
  );

const sendButton = () => screen.getByRole('button', { name: /^send$/i }) as HTMLButtonElement;
const reviewButton = () => screen.getByRole('button', { name: /review requirements/i }) as HTMLButtonElement;
const input = () => screen.getByLabelText(/your message/i) as HTMLInputElement;

// ---- 1. keyless: both controls disabled, with ONE concise reason -----------------------------------

describe('no-key local-live: the controls refuse work they cannot do', () => {
  it('disables Send and Review requirements immediately on a keyless capabilities answer', () => {
    shellFor(routedFetch({ model: 'fake-model-for-tests', keyConfigured: false }), false);
    expect(sendButton().disabled).toBe(true);
    expect(reviewButton().disabled).toBe(true);
  });

  it('shows a visible CONCISE reason beside the disabled controls', () => {
    shellFor(routedFetch({ model: 'fake-model-for-tests', keyConfigured: false }), false);
    const reason = screen.getByText(LIVE_NO_KEY_CONTROL_REASON);
    expect(reason).toBeTruthy();
    // Beside the controls, not a tooltip and not buried at the bottom of the page.
    expect(reason.closest('form')).not.toBeNull();
  });

  it('renders the FULL no-key explanation exactly once — the banner owns it', () => {
    shellFor(routedFetch({ model: 'fake-model-for-tests', keyConfigured: false }), false);
    const full = screen.getAllByText((_, el) => el?.textContent?.includes(LIVE_NO_KEY_NOTICE) === true);
    // Ancestors match too; the deepest element carrying it must be unique.
    const deepest = full.filter((el) => !full.some((other) => other !== el && el.contains(other)));
    expect(deepest).toHaveLength(1);
    expect(deepest[0]?.closest('aside')).not.toBeNull(); // the runtime banner
  });

  it('makes NO request when a submit is attempted while disabled', async () => {
    const fetchFn = routedFetch({ model: 'fake-model-for-tests', keyConfigured: false });
    shellFor(fetchFn, false);
    fireEvent.change(input(), { target: { value: DRAFT } });
    fireEvent.click(sendButton());
    fireEvent.submit(input().closest('form') as HTMLFormElement);
    fireEvent.click(reviewButton());
    await waitFor(() => expect(fetchFn).not.toHaveBeenCalled());
  });

  it('preserves the typed text as an UNSENT draft', () => {
    shellFor(routedFetch({ model: 'fake-model-for-tests', keyConfigured: false }), false);
    fireEvent.change(input(), { target: { value: DRAFT } });
    fireEvent.submit(input().closest('form') as HTMLFormElement);
    expect(input().value).toBe(DRAFT);
  });

  it('never appends the draft to the transcript', () => {
    shellFor(routedFetch({ model: 'fake-model-for-tests', keyConfigured: false }), false);
    fireEvent.change(input(), { target: { value: DRAFT } });
    fireEvent.submit(input().closest('form') as HTMLFormElement);
    expect(screen.queryByRole('list', { name: /conversation transcript/i })).toBeNull();
    expect(screen.queryByText(DRAFT, { selector: 'p' })).toBeNull();
  });

  it('does not navigate to Requirements Review', () => {
    shellFor(routedFetch({ model: 'fake-model-for-tests', keyConfigured: false }), false);
    fireEvent.click(reviewButton());
    expect(screen.getByRole('heading', { name: /^conversation$/i })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /requirements review/i })).toBeNull();
  });

  it('does not touch the interpretation state — no contradiction callout appears', () => {
    shellFor(routedFetch({ model: 'fake-model-for-tests', keyConfigured: false }), false);
    fireEvent.change(input(), { target: { value: DRAFT } });
    fireEvent.submit(input().closest('form') as HTMLFormElement);
    expect(screen.queryByText(/not yours|not my project/i)).toBeNull();
  });
});

// ---- 2. stale capabilities: the server says no-api-key after the page believed otherwise ----------

describe('stale capabilities: a late no-api-key answer is non-destructive', () => {
  /** Capabilities said "configured"; the server has since lost its key. */
  function staleShell() {
    const healthy = liveDeps();
    let hasKey = true;
    const fetchFn = vi.fn<FetchLike>(async (path, init) => {
      const deps: ApiDeps = hasKey ? healthy : { model: 'fake-model-for-tests', keyConfigured: false };
      const result = await route(deps, init?.method ?? 'GET', path, init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as unknown));
      return { ok: result.status < 400, status: result.status, json: async () => result.body } as Response;
    });
    const view = shellFor(fetchFn, true);
    return { view, fetchFn, loseKey: () => (hasKey = false) };
  }

  it('keeps the text, the transcript and the screen, and shows the concise reason', async () => {
    // Pending-turn era, intent preserved and STRONGER: the submitted text survives as a visible
    // FAILED pending turn (with the honest error), the committed transcript never gains it, the
    // screen does not move, and the concise no-key reason disables further attempts.
    const { loseKey } = staleShell();

    // one healthy turn first, so there IS a transcript to lose
    fireEvent.change(input(), { target: { value: 'a bike tracker' } });
    fireEvent.click(sendButton());
    const transcript = await screen.findByRole('list', { name: /conversation transcript/i });
    expect(within(transcript).getByText(/a bike tracker/)).toBeTruthy();

    loseKey();
    fireEvent.change(input(), { target: { value: DRAFT } });
    fireEvent.click(sendButton());

    expect(await screen.findByText(LIVE_NO_KEY_CONTROL_REASON)).toBeTruthy();
    // the submitted text survives, visibly, as a FAILED pending turn — never silently dropped …
    const bubble = screen.getByTestId('pending-turn');
    expect(bubble.getAttribute('data-status')).toBe('failed');
    expect(bubble.textContent).toContain(DRAFT);
    // … the committed transcript is unchanged, and the rejected message was never appended …
    const after = screen.getByRole('list', { name: /conversation transcript/i });
    expect(within(after).getByText(/a bike tracker/)).toBeTruthy();
    expect(within(after).queryByText(DRAFT)).toBeNull();
    // … and the screen did not move.
    expect(screen.getByRole('heading', { name: /^conversation$/i })).toBeTruthy();
  });

  it('a stale no-api-key on extraction leaves the conversation screen and the transcript intact', async () => {
    const { loseKey } = staleShell();
    fireEvent.change(input(), { target: { value: 'a bike tracker' } });
    fireEvent.click(sendButton());
    await screen.findByRole('list', { name: /conversation transcript/i });

    loseKey();
    fireEvent.click(reviewButton());
    expect(await screen.findByText(LIVE_NO_KEY_CONTROL_REASON)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /requirements review/i })).toBeNull();
    expect(within(screen.getByRole('list', { name: /conversation transcript/i })).getByText(/a bike tracker/)).toBeTruthy();
  });

  it('states the failure ONCE — the concise reason, not the full notice repeated', async () => {
    const { loseKey } = staleShell();
    fireEvent.change(input(), { target: { value: 'a bike tracker' } });
    fireEvent.click(sendButton());
    await screen.findByRole('list', { name: /conversation transcript/i });
    loseKey();
    fireEvent.change(input(), { target: { value: DRAFT } });
    fireEvent.click(sendButton());
    await screen.findByText(LIVE_NO_KEY_CONTROL_REASON);
    expect(screen.getAllByText(LIVE_NO_KEY_CONTROL_REASON)).toHaveLength(1);
    expect(screen.queryByText(LIVE_NO_KEY_NOTICE)).toBeNull();
  });
});

// ---- 3. the configured and demo runtimes are untouched ---------------------------------------------

describe('a configured local-live runtime is unaffected', () => {
  it('enables Send, sends, and shows no no-key reason', async () => {
    const fetchFn = routedFetch(liveDeps());
    shellFor(fetchFn, true);
    expect(sendButton().disabled).toBe(false);
    expect(screen.queryByText(LIVE_NO_KEY_CONTROL_REASON)).toBeNull();

    fireEvent.change(input(), { target: { value: DRAFT } });
    fireEvent.click(sendButton());
    const transcript = await screen.findByRole('list', { name: /conversation transcript/i });
    expect(within(transcript).getByText(new RegExp(DRAFT))).toBeTruthy();
    expect(fetchFn).toHaveBeenCalledWith(API_PATHS.turn, expect.anything());
    // a delivered message clears the draft — the input is only sticky when nothing was sent
    expect(input().value).toBe('');
  });
});

describe('the offline demonstration is unaffected', () => {
  it('keeps its controls enabled and shows no no-key reason', () => {
    render(<AppShell deps={buildDemoWebAppDependencies()} />);
    expect(sendButton().disabled).toBe(false);
    expect(screen.queryByText(LIVE_NO_KEY_CONTROL_REASON)).toBeNull();
    expect(screen.getByText(/Offline demonstration/)).toBeTruthy();
  });

  it('still rejects unsupported free-form input with the demonstration wording and keeps the draft', async () => {
    render(<AppShell deps={buildDemoWebAppDependencies()} />);
    fireEvent.change(input(), { target: { value: 'I want a Warhammer clock with skulls' } });
    fireEvent.click(sendButton());
    expect(await screen.findByText(/cannot interpret a different project/)).toBeTruthy();
    expect(input().value).toBe('I want a Warhammer clock with skulls');
    expect(screen.queryByRole('list', { name: /conversation transcript/i })).toBeNull();
  });

  it('still accepts a guided choice and appends it', async () => {
    render(<AppShell deps={buildDemoWebAppDependencies()} />);
    const guided = 'I want a bike GPS tracker with a button, on an Arduino Uno';
    fireEvent.click(screen.getByRole('button', { name: guided }));
    const transcript = await screen.findByRole('list', { name: /conversation transcript/i });
    expect(within(transcript).getByText(new RegExp(guided))).toBeTruthy();
  });
});
