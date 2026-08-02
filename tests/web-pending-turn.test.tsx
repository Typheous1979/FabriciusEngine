// @vitest-environment happy-dom
// Optimistic pending-turn UX for LOCAL-LIVE conversations (PR #82 integration pass). A live model
// call takes seconds; the operator needs to see their message the moment they send it — but the
// committed transcript is server-authoritative (the no-key correction's lesson: a message that was
// never delivered must never sit in the record of a conversation that never happened). So the
// submitted message lives in a SEPARATE pending turn: displayed immediately, replaced by the
// validated server-returned transcript on success, marked failed (text kept, Retry offered) on
// failure — and the committed transcript + continuation state never move until the server says so.
//
// The status is provider-neutral ("Fabricius is thinking…"), the timer is client-side ELAPSED time
// only (never a percentage or an estimate), it stops on success/failure/unmount, respects
// prefers-reduced-motion, and is announced accessibly without spamming aria-live every second.
// No-key mode never creates a pending turn; the offline demo is untouched.

import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, within, cleanup, waitFor, act } from '@testing-library/react';
import { AppShell } from '../src/web/app-shell';
import { buildServerWebAppDependencies } from '../src/web/server/server-runtime';
import { buildDemoWebAppDependencies } from '../src/web/demo/demo-runtime';
import type { FetchLike } from '../src/web/server/api-client';
import { API_PATHS, type ContinuationState } from '../src/api/contract';
import { appReducer, initialAppState } from '../src/web/app-state';
import { PENDING_THINKING_STATUS } from '../src/web/ui-copy';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const DRAFT = 'I want a bike GPS tracker with a button';

/** A turn endpoint whose resolution the TEST controls — the window where pending UX must show. */
function deferredTurnFetch() {
  const calls: string[] = [];
  let resolveTurn: (body: unknown) => void = () => undefined;
  let rejectTurn: (err: unknown) => void = () => undefined;
  const fetchFn: FetchLike = async (path, init) => {
    calls.push(path);
    if (path !== API_PATHS.turn) throw new TypeError('unexpected path');
    const body = JSON.parse(String(init?.body)) as { state: ContinuationState };
    const payload = await new Promise<unknown>((resolve, reject) => {
      resolveTurn = (b) => resolve(b ?? successBody(body.state));
      rejectTurn = reject;
    });
    return { ok: true, status: 200, json: async () => payload } as Response;
  };
  const successBody = (carried: ContinuationState) => ({
    ok: true,
    reply: 'What board are you using?',
    state: {
      ...carried,
      transcript: {
        turns: [...carried.transcript.turns, { role: 'assistant', content: 'What board are you using?' }],
      },
    },
  });
  return {
    fetchFn,
    calls,
    succeed: () => resolveTurn(undefined),
    fail: () => rejectTurn(new TypeError('Failed to fetch')),
  };
}

const liveShell = (fetchFn: FetchLike, keyConfigured = true) =>
  render(
    <AppShell deps={buildServerWebAppDependencies({ fetchFn, keyConfigured, model: 'fake-model-for-tests' })} />,
  );

const input = () => screen.getByLabelText(/your message/i) as HTMLInputElement;
const send = () => screen.getByRole('button', { name: /^send$/i });
const submitDraft = (text = DRAFT) => {
  fireEvent.change(input(), { target: { value: text } });
  fireEvent.click(send());
};
const pendingBubble = () => screen.queryByTestId('pending-turn');

describe('pending turn appears immediately', () => {
  it('shows the submitted message as pending BEFORE the response resolves, and clears the input', async () => {
    const { fetchFn } = deferredTurnFetch();
    liveShell(fetchFn);
    submitDraft();
    const bubble = await screen.findByTestId('pending-turn');
    expect(bubble.textContent).toContain(DRAFT);
    expect(bubble.getAttribute('data-status')).toBe('pending');
    expect(input().value).toBe(''); // the text moved into the pending turn — not lost, not duplicated
  });

  it('shows the provider-neutral thinking status and an elapsed-seconds timer', async () => {
    vi.useFakeTimers();
    const { fetchFn } = deferredTurnFetch();
    liveShell(fetchFn);
    submitDraft();
    const bubble = screen.getByTestId('pending-turn');
    expect(within(bubble).getByText(PENDING_THINKING_STATUS)).toBeTruthy();
    expect(PENDING_THINKING_STATUS).toBe('Fabricius is thinking…');
    // elapsed time only — never percent or an estimate
    expect(bubble.textContent).not.toMatch(/%|percent|estimat|remaining/i);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(within(bubble).getByTestId('pending-elapsed').textContent).toMatch(/3\s*s/);
  });

  it('keeps the committed transcript UNCHANGED while the turn is pending', async () => {
    const { fetchFn } = deferredTurnFetch();
    liveShell(fetchFn);
    submitDraft();
    await screen.findByTestId('pending-turn');
    // No committed transcript entry exists — the pending turn is a separate surface.
    expect(screen.queryByRole('list', { name: /conversation transcript/i })).toBeNull();
  });
});

describe('success path', () => {
  it('replaces the pending turn with the validated server transcript + assistant reply', async () => {
    const { fetchFn, succeed } = deferredTurnFetch();
    liveShell(fetchFn);
    submitDraft();
    await screen.findByTestId('pending-turn');
    succeed();
    const transcript = await screen.findByRole('list', { name: /conversation transcript/i });
    await waitFor(() => expect(pendingBubble()).toBeNull());
    // exactly one committed copy of the user turn, plus the assistant reply
    expect(within(transcript).getAllByText(DRAFT)).toHaveLength(1);
    expect(within(transcript).getByText(/What board are you using/)).toBeTruthy();
    expect(screen.queryByText(PENDING_THINKING_STATUS)).toBeNull();
  });
});

describe('failure and retry', () => {
  it('keeps the text visible, marks it failed, shows the honest error, and offers Retry', async () => {
    const { fetchFn, fail } = deferredTurnFetch();
    liveShell(fetchFn);
    submitDraft();
    await screen.findByTestId('pending-turn');
    fail();
    await waitFor(() => expect(pendingBubble()?.getAttribute('data-status')).toBe('failed'));
    const bubble = screen.getByTestId('pending-turn');
    expect(bubble.textContent).toContain(DRAFT);
    expect(bubble.textContent).toMatch(/not responding/i);
    expect(within(bubble).getByRole('button', { name: /retry/i })).toBeTruthy();
    // the committed transcript and the thinking status are untouched by the failure
    expect(screen.queryByRole('list', { name: /conversation transcript/i })).toBeNull();
    expect(screen.queryByText(PENDING_THINKING_STATUS)).toBeNull();
  });

  it('Retry re-submits WITHOUT duplicating transcript turns', async () => {
    const { fetchFn, fail, succeed, calls } = deferredTurnFetch();
    liveShell(fetchFn);
    submitDraft();
    await screen.findByTestId('pending-turn');
    fail();
    await waitFor(() => expect(pendingBubble()?.getAttribute('data-status')).toBe('failed'));
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    await waitFor(() => expect(pendingBubble()?.getAttribute('data-status')).toBe('pending'));
    succeed();
    const transcript = await screen.findByRole('list', { name: /conversation transcript/i });
    await waitFor(() => expect(pendingBubble()).toBeNull());
    expect(within(transcript).getAllByText(DRAFT)).toHaveLength(1);
    expect(calls.filter((c) => c === API_PATHS.turn)).toHaveLength(2); // two attempts, one committed turn
  });
});

describe('duplicate submission and no-key mode', () => {
  it('blocks a second submission while one turn is pending', async () => {
    const { fetchFn, calls } = deferredTurnFetch();
    liveShell(fetchFn);
    submitDraft();
    await screen.findByTestId('pending-turn');
    fireEvent.change(input(), { target: { value: 'second message' } });
    fireEvent.click(send());
    fireEvent.submit(input().closest('form') as HTMLFormElement);
    expect(calls.filter((c) => c === API_PATHS.turn)).toHaveLength(1);
    expect(screen.getAllByTestId('pending-turn')).toHaveLength(1);
    expect(screen.getByTestId('pending-turn').textContent).toContain(DRAFT);
  });

  it('the reducer itself refuses a turn-submitted while one is pending (pure guard)', () => {
    let s = appReducer(initialAppState, { type: 'turn-submitted', content: 'one', startedAt: 1000 });
    s = appReducer(s, { type: 'turn-submitted', content: 'two', startedAt: 2000 });
    expect(s.pending?.content).toBe('one');
  });

  it('no-key mode never creates a pending turn and issues no request', async () => {
    const fetchFn = vi.fn<FetchLike>();
    liveShell(fetchFn, false);
    fireEvent.change(input(), { target: { value: DRAFT } });
    fireEvent.submit(input().closest('form') as HTMLFormElement);
    await Promise.resolve();
    expect(pendingBubble()).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
    expect(input().value).toBe(DRAFT); // known-no-key keeps the draft in the input, as before
  });
});

describe('timer discipline', () => {
  it('stops and removes the timer on success', async () => {
    vi.useFakeTimers();
    const { fetchFn, succeed } = deferredTurnFetch();
    liveShell(fetchFn);
    submitDraft();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0); // let the fetch reach its deferred promise
    });
    expect(screen.getByTestId('pending-turn')).toBeTruthy();
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    succeed();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0); // flush the resolution through the shell dispatch
    });
    expect(pendingBubble()).toBeNull();
    expect(vi.getTimerCount()).toBe(0); // the interval was cleared, not orphaned
  });

  it('cleans the timer up on unmount', () => {
    vi.useFakeTimers();
    const { fetchFn } = deferredTurnFetch();
    const view = liveShell(fetchFn);
    submitDraft();
    expect(screen.getByTestId('pending-turn')).toBeTruthy();
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('announces the status ONCE via role=status and keeps the ticking seconds OUT of aria-live', () => {
    vi.useFakeTimers();
    const { fetchFn } = deferredTurnFetch();
    liveShell(fetchFn);
    submitDraft();
    const bubble = screen.getByTestId('pending-turn');
    const status = within(bubble).getByRole('status');
    expect(status.textContent).toContain(PENDING_THINKING_STATUS);
    // the elapsed counter is visually present but aria-hidden, so SR users are not spammed each second
    const elapsed = within(bubble).getByTestId('pending-elapsed');
    expect(elapsed.getAttribute('aria-hidden')).toBe('true');
    expect(status.contains(elapsed)).toBe(false);
  });

  it('respects prefers-reduced-motion: the counter ticks coarsely instead of every second', async () => {
    vi.useFakeTimers();
    const original = window.matchMedia;
    window.matchMedia = ((query: string) =>
      ({ matches: /prefers-reduced-motion:\s*reduce/.test(query), media: query, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
    try {
      const { fetchFn } = deferredTurnFetch();
      liveShell(fetchFn);
      submitDraft();
      const bubble = screen.getByTestId('pending-turn');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      // under reduced motion a 1s tick changes nothing…
      expect(within(bubble).getByTestId('pending-elapsed').textContent).toMatch(/0\s*s/);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000);
      });
      // …but the coarse 5s tick still reports honest elapsed time
      expect(within(bubble).getByTestId('pending-elapsed').textContent).toMatch(/5\s*s/);
    } finally {
      window.matchMedia = original;
    }
  });
});

describe('offline demo is unchanged', () => {
  it('the demo shows no pending turn, no thinking status, and appends via the runtime as before', async () => {
    render(<AppShell deps={buildDemoWebAppDependencies()} />);
    const guided = 'I want a bike GPS tracker with a button, on an Arduino Uno';
    fireEvent.click(screen.getByRole('button', { name: guided }));
    const transcript = await screen.findByRole('list', { name: /conversation transcript/i });
    expect(within(transcript).getByText(new RegExp(guided))).toBeTruthy();
    expect(pendingBubble()).toBeNull();
    expect(screen.queryByText(PENDING_THINKING_STATUS)).toBeNull();
  });
});
