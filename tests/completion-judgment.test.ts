// Completion + sufficiency judgment (#39) — MECHANICS ONLY, network-free (inline capturing spies per the
// interviewer.test.ts pattern). CI proves the mechanism: the deterministic override is absolute and bypasses
// the LLM (call-count 0), judgment results pass through intact, ANY failure/malformed result degrades to
// not-done (never falsely completes, never throws), the no-client construction is deterministic-only, and the
// one-prompt-back action rule. The judgment QUALITY (does the model classify "that works" correctly?) is
// un-gateable here — that is the env-gated real-model file (completion-judgment.integration.test.ts).

import { describe, it, expect } from 'vitest';
import { ConversationStateMachine } from '../src/modules/conversation/conversation-state-machine';
import {
  buildCompletionJudgmentPrompt,
  resolveCompletionAction,
} from '../src/modules/conversation/completion-judgment';
import type { CompletionJudgment } from '../src/shared/models';
import type { LlmClient } from '../src/shared/llm/llm-client';
import { BudgetExceededError } from '../src/shared/llm/usage-meter';
import type { Transcript } from '../src/modules/conversation/conversation-module';

/** A spy LlmClient whose extractStructured returns (or throws) a canned value and counts its calls. */
function spyClient(result: () => unknown): { client: LlmClient; calls: () => number } {
  let count = 0;
  const client: LlmClient = {
    async complete(_prompt: string): Promise<string> {
      return 'ok';
    },
    async extractStructured<T>(_prompt: string, _schemaName: string): Promise<T> {
      count += 1;
      return result() as T;
    },
  };
  return { client, calls: () => count };
}

const midInterview: Transcript = {
  turns: [
    { role: 'user', content: 'I want a plant monitor with an ESP32.' },
    { role: 'assistant', content: 'How many soil sensors, and do you want a display?' },
    { role: 'user', content: 'Two sensors and a small OLED.' },
  ],
};

const endingWith = (content: string): Transcript => ({
  turns: [...midInterview.turns, { role: 'assistant', content: 'Anything else?' }, { role: 'user', content }],
});

describe('resolveCompletionAction — the one-prompt-back rule (pure)', () => {
  it('not done -> continue (regardless of promptedBack)', () => {
    expect(resolveCompletionAction({ done: false, sufficient: false }, false)).toBe('continue');
    expect(resolveCompletionAction({ done: false, sufficient: true }, true)).toBe('continue');
  });
  it('done + sufficient -> terminate', () => {
    expect(resolveCompletionAction({ done: true, sufficient: true }, false)).toBe('terminate');
  });
  it('done + insufficient, not yet prompted back -> prompt-back', () => {
    expect(resolveCompletionAction({ done: true, sufficient: false, missing: 'power' }, false)).toBe('prompt-back');
  });
  it('done + insufficient AFTER a prompt-back -> terminate (a repeated done is respected)', () => {
    expect(resolveCompletionAction({ done: true, sufficient: false }, true)).toBe('terminate');
  });
});

describe('judgeCompletion — the deterministic override is absolute (zero LLM calls)', () => {
  it.each(['generate it', 'Generate it!'])('override %j -> done+sufficient with NO LLM call', async (content) => {
    const spy = spyClient(() => ({ done: false, sufficient: false })); // would say not-done if consulted
    const sm = new ConversationStateMachine(spy.client);
    expect(await sm.judgeCompletion(endingWith(content))).toEqual({ done: true, sufficient: true });
    expect(spy.calls()).toBe(0); // the LLM was bypassed entirely
  });
});

describe('judgeCompletion — judgment results pass through intact', () => {
  it.each<CompletionJudgment>([
    { done: false, sufficient: false },
    { done: true, sufficient: true },
    { done: true, sufficient: false, missing: 'power' },
  ])('returns the model judgment unchanged: %j', async (judgment) => {
    const spy = spyClient(() => judgment);
    const sm = new ConversationStateMachine(spy.client);
    expect(await sm.judgeCompletion(endingWith('I think we are getting close'))).toEqual(judgment);
    expect(spy.calls()).toBe(1);
  });
});

describe('judgeCompletion — failure degrades to not-done (never falsely completes, never throws)', () => {
  it('an LLM error -> {done:false, sufficient:false}', async () => {
    const spy = spyClient(() => {
      throw new Error('simulated API outage');
    });
    const sm = new ConversationStateMachine(spy.client);
    expect(await sm.judgeCompletion(endingWith('hmm'))).toEqual({ done: false, sufficient: false });
  });
  it('a malformed result (done not boolean) -> {done:false, sufficient:false}', async () => {
    const spy = spyClient(() => ({ done: 'yes', sufficient: true }));
    const sm = new ConversationStateMachine(spy.client);
    expect(await sm.judgeCompletion(endingWith('hmm'))).toEqual({ done: false, sufficient: false });
  });
  it('the override still completes even when the LLM would fail (outage-proof escape hatch)', async () => {
    const spy = spyClient(() => {
      throw new Error('simulated API outage');
    });
    const sm = new ConversationStateMachine(spy.client);
    expect(await sm.judgeCompletion(endingWith('generate it'))).toEqual({ done: true, sufficient: true });
    expect(spy.calls()).toBe(0);
  });

  // M7 Layer 3: the ONE exception to the swallow — the hard dollar cap must escape, or a metered driver
  // would keep paying for judgments forever (the catch above would rebrand the stop as "not done yet").
  it('BudgetExceededError RETHROWS — the budget stop must never be swallowed into not-done', async () => {
    const spy = spyClient(() => {
      throw new BudgetExceededError(2.01, 2);
    });
    const sm = new ConversationStateMachine(spy.client);
    await expect(sm.judgeCompletion(endingWith('hmm'))).rejects.toBeInstanceOf(BudgetExceededError);
  });
});

describe('judgeCompletion — no client = deterministic-only', () => {
  it('a non-override turn -> not-done (never falsely completes)', async () => {
    const sm = new ConversationStateMachine();
    expect(await sm.judgeCompletion(endingWith("that's all"))).toEqual({ done: false, sufficient: false });
  });
  it('the override completes without any client', async () => {
    const sm = new ConversationStateMachine();
    expect(await sm.judgeCompletion(endingWith('generate it'))).toEqual({ done: true, sufficient: true });
  });
});

describe('buildCompletionJudgmentPrompt — a small rubric + the role-labeled transcript', () => {
  it('contains the done/sufficient/missing rubric and threads the turns', () => {
    const prompt = buildCompletionJudgmentPrompt(midInterview);
    expect(prompt).toMatch(/done:/);
    expect(prompt).toMatch(/sufficient:/);
    expect(prompt).toMatch(/missing:/);
    expect(prompt).toContain('user: I want a plant monitor with an ESP32.');
    expect(prompt).toContain('assistant: How many soil sensors, and do you want a display?');
  });
});
