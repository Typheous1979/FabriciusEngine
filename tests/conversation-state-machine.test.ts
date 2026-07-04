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
        // #39: the explicit override is the only DETERMINISTIC completion (was "That's all." under the #40
        // anchor-fix; affirmation phrases are now LLM-judged). The state walk it drives is unchanged.
        { role: 'user', content: 'generate it' },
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
    // #39: the explicit override terminates deterministically (was "Go ahead." under the #40 anchor-fix;
    // affirmation phrases are now LLM-judged via judgeCompletion, not run()).
    const trace = sm.run({
      turns: [{ role: 'user', content: 'generate it' }],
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
    // #38/#39: a completion turn cannot also carry a need keyword (the pre-#40 single turn only did so via
    // the substring bug). Need fires first, THEN the explicit override ("generate it" — was "Go ahead."
    // under the #40 anchor-fix) — preserving the absorbing proof (the post-completion LED need is ignored)
    // and the toolCalls === [temperature] assertion.
    const trace = sm.run({
      turns: [
        { role: 'user', content: 'A temperature logger.' }, // fires temperature; gathering -> ready
        { role: 'user', content: 'generate it' }, // the deterministic override -> complete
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

// #39: deterministic completion in run() is the explicit OVERRIDE only — exact-match "generate it" (with the
// #38/#40 essential-message normalization). Everything else — including whole-message affirmations — is
// LLM-judged via judgeCompletion (see completion-judgment tests), because "that's all" answering a
// sub-question vs. ending the design is a semantic call a regex cannot make. The MUST-NOT cases lock the
// override from ever widening back; the FLIPPED cases (formerly deterministic completers under the #40
// anchor-fix) are this increment's red-then-green anchor.
describe('ConversationStateMachine — deterministic completion is the explicit override only (#39)', () => {
  // Natural mid-interview answers that CONTAIN a completion-ish phrase but are not completion intent.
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

  // The explicit override still terminates (incl. the punctuation case locking the normalization).
  const OVERRIDE_COMPLETES = ['generate it', 'Generate it!'];
  for (const content of OVERRIDE_COMPLETES) {
    it(`completes on the explicit override: ${JSON.stringify(content)}`, () => {
      expect(sm.run({ turns: [{ role: 'user', content }] }).terminated).toBe(true);
    });
  }

  // FLIPPED from the #40 anchor-fix: these whole-message affirmations are no longer DETERMINISTIC
  // completions — their completion semantics moved to the LLM judgment (env-gated real-model tests).
  const NO_LONGER_DETERMINISTIC = ["that's all", 'looks good', "I'm done"];
  for (const content of NO_LONGER_DETERMINISTIC) {
    it(`no longer deterministically completes (LLM-judged instead): ${JSON.stringify(content)}`, () => {
      expect(sm.run({ turns: [{ role: 'user', content }] }).terminated).toBe(false);
    });
  }
});
