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
        // #38: whole-message completion signal (was "That's all, build it." — a multi-phrase form the
        // anchor-fix no longer treats as completion; the state walk it drives is unchanged).
        { role: 'user', content: "That's all." },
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
    // #38: a WHOLE-MESSAGE completion signal terminates (was the longer "Build a temperature logger, that
    // works, go ahead." — which only completed via substring matching, the bug this fix removes).
    const trace = sm.run({
      turns: [{ role: 'user', content: 'Go ahead.' }],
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
    // #38: a whole-message completion turn can no longer ALSO carry a need keyword (the old single turn
    // "Build a temperature logger, that works, go ahead." both fired 'temperature' AND completed only via
    // substring). Split so the need fires first, THEN a whole-message completion — preserving the absorbing
    // proof (the post-completion LED need is ignored) and the toolCalls === [temperature] assertion.
    const trace = sm.run({
      turns: [
        { role: 'user', content: 'A temperature logger.' }, // fires temperature; gathering -> ready
        { role: 'user', content: 'Go ahead.' }, // whole-message completion -> complete
        { role: 'user', content: 'Actually add an LED.' }, // after completion: ignored
      ],
    });
    expect(trace.states).toEqual(['ready', 'complete', 'complete']);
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

// #38 anchor-fix: completion fires only when a completion phrase is the user's WHOLE / ESSENTIAL message,
// not when it appears as a SUBSTRING of a longer mid-interview answer. This is the INTERIM MITIGATION — the
// remaining #38 faults (the phrase set conflates topic-level affirmation with completion intent; no
// confirmation gate) are resolved by the LLM-based fix in #39; #38 stays open. The MUST-NOT cases are the
// red-then-green: they terminate via substring BEFORE the anchor change and do not after.
describe('ConversationStateMachine — completion is a whole-message signal, not a substring (#38)', () => {
  // Natural mid-interview answers that CONTAIN a completion phrase but are not completion intent.
  const MUST_NOT_COMPLETE = [
    'three sounds good',
    'ok sounds good',
    'yeah that works for me',
    'go ahead and add a second sensor',
    "let's build it around an ESP32",
    "yes, that's it — the DS18B20",
    "that's all the sensors for now",
    "I'm done with the sensors, what about power?",
    'the power side is all set',
  ];
  for (const content of MUST_NOT_COMPLETE) {
    it(`does NOT complete on a mid-interview answer: ${JSON.stringify(content)}`, () => {
      expect(sm.run({ turns: [{ role: 'user', content }] }).terminated).toBe(false);
    });
  }

  // Whole-message completion signals still terminate (incl. a punctuation case, to lock the normalization).
  const MUST_COMPLETE = ['generate it', "that's all", 'looks good', "I'm done", 'Generate it!'];
  for (const content of MUST_COMPLETE) {
    it(`completes on a whole-message signal: ${JSON.stringify(content)}`, () => {
      expect(sm.run({ turns: [{ role: 'user', content }] }).terminated).toBe(true);
    });
  }
});
