import { describe, it, expect } from 'vitest';
import { ConversationStateMachine } from '../src/modules/conversation/conversation-state-machine';
import type { Transcript } from '../src/modules/conversation/conversation-module';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';

// M1 increment 2: the conversation STATE MACHINE, tested structurally over FROZEN transcripts
// (ADR-0005). This is DISTINCT from extraction (tests/conversation.test.ts): here we assert state
// transitions, termination, and tool-call firing as control-flow — NOT Requirements extraction, and
// NOT recommendation quality (that is M3). All deterministic, no LLM, no network.

const sm = new ConversationStateMachine();

describe('ConversationStateMachine — transitions', () => {
  it('walks gathering -> ready -> complete and records state after every turn', () => {
    const transcript: Transcript = {
      turns: [
        { role: 'user', content: 'Hi, I want to build something.' },
        { role: 'assistant', content: 'Sure! What are you building?' },
        { role: 'user', content: 'A temperature logger.' },
        { role: 'assistant', content: 'Nice, on which MCU?' },
        { role: 'user', content: 'An ESP32, and add a status LED.' },
        { role: 'user', content: "That's all, build it." },
      ],
    };
    const trace = sm.run(transcript);

    // Exact transition history (one entry per turn, assistant turns carry state forward).
    expect(trace.states).toEqual(['gathering', 'gathering', 'ready', 'ready', 'ready', 'complete']);
    expect(trace.finalState).toBe('complete');
  });

  it('stays in gathering when no design intent is expressed', () => {
    const transcript: Transcript = {
      turns: [
        { role: 'user', content: 'Hello there.' },
        { role: 'assistant', content: 'Hi! How can I help?' },
        { role: 'user', content: 'Just exploring options.' },
      ],
    };
    const trace = sm.run(transcript);
    expect(trace.states).toEqual(['gathering', 'gathering', 'gathering']);
    expect(trace.finalState).toBe('gathering');
  });
});

describe('ConversationStateMachine — termination', () => {
  it('terminates only on a completion signal (positive)', () => {
    const trace = sm.run({
      turns: [{ role: 'user', content: 'Build a temperature logger, that works, go ahead.' }],
    });
    expect(trace.terminated).toBe(true);
    expect(trace.finalState).toBe('complete');
  });

  it('does NOT terminate without a completion signal (proves termination is conditional)', () => {
    const trace = sm.run({
      turns: [
        { role: 'user', content: 'I want a temperature logger on an ESP32.' },
        { role: 'assistant', content: 'Got it.' },
      ],
    });
    expect(trace.terminated).toBe(false);
    expect(trace.finalState).not.toBe('complete');
  });

  it('treats complete as an absorbing state — no transitions or tool calls after termination', () => {
    const trace = sm.run({
      turns: [
        { role: 'user', content: 'Build a temperature logger, that works, go ahead.' },
        { role: 'user', content: 'Actually add an LED.' }, // after completion: ignored
      ],
    });
    expect(trace.states).toEqual(['complete', 'complete']);
    // The LED need on the post-completion turn must NOT fire a tool call.
    expect(trace.toolCalls).toEqual([{ kind: 'component-search', query: 'temperature' }]);
  });
});

describe('ConversationStateMachine — tool-call firing', () => {
  it('fires a component-search per distinct need, ordered by appearance', () => {
    const trace = sm.run({
      turns: [
        { role: 'user', content: 'A temperature logger.' },
        { role: 'user', content: 'An ESP32, and add a status LED.' },
      ],
    });
    expect(trace.toolCalls).toEqual([
      { kind: 'component-search', query: 'temperature' },
      { kind: 'component-search', query: 'esp32' },
      { kind: 'component-search', query: 'led' },
    ]);
    // Per-turn firing structure: the second user turn fires exactly [esp32, led].
    expect(trace.steps[1].toolCalls).toEqual([
      { kind: 'component-search', query: 'esp32' },
      { kind: 'component-search', query: 'led' },
    ]);
  });

  it('fires NO tool calls when no component need is present (proves firing is conditional)', () => {
    const trace = sm.run({
      turns: [{ role: 'user', content: 'Just exploring options for now.' }],
    });
    expect(trace.toolCalls).toEqual([]);
  });

  it('fires well-formed calls that the search adapter accepts (structural wiring, not quality)', async () => {
    const trace = sm.run({
      turns: [{ role: 'user', content: 'I need a temperature sensor and a humidity reading.' }],
    });
    expect(trace.toolCalls).toEqual([
      { kind: 'component-search', query: 'temperature' },
      { kind: 'component-search', query: 'humidity' },
    ]);

    // The fired queries reach the adapter and return structurally-valid Part[] (no quality judgment).
    const provider = new FixtureComponentSearchProvider();
    for (const call of trace.toolCalls) {
      const parts = await provider.search(call.query);
      expect(Array.isArray(parts)).toBe(true);
      expect(parts.length).toBeGreaterThan(0);
    }
  });

  it('does not fire on assistant turns', () => {
    const trace = sm.run({
      turns: [
        { role: 'user', content: 'A temperature logger.' },
        { role: 'assistant', content: 'I will look for a temperature sensor and an LED for you.' },
      ],
    });
    // Only the user turn fired; the assistant turn (even mentioning needs) fires nothing.
    expect(trace.toolCalls).toEqual([{ kind: 'component-search', query: 'temperature' }]);
    expect(trace.steps[1].toolCalls).toEqual([]);
  });
});
