// The web completion handoff + the prompt-scaffolding fix (PR #82 operator-review blockers 1 & 2).
//
// Blocker 1 — the live web assistant told the operator to "type exactly: generate it (and /done)":
// CLI commands leaking into a UI that has buttons. The fix is STRUCTURAL, not string replacement: the
// server derives a `readyForReview` outcome from the SAME shared completion judgment the CLI uses
// (resolveCompletionAction), answers the terminating turn with authored neutral wording and NO
// interviewer call, and the web-variant interviewer system prompt hands off to the Review requirements
// ACTION instead of a typed command. The CLI keeps its typed overrides byte-for-byte.
//
// Blocker 2 — a live reply contained "user: same power supply Write the assistant's next message:" —
// the folded single-string prompt echoed back. The fix: the Anthropic request now carries the system
// instructions in the SYSTEM field and each transcript turn as a structured user/assistant message;
// the trailing "Write the assistant's next message:" scaffold no longer exists on that path. A
// fail-closed guard rejects recognizable scaffolding in a reply as model-output-invalid — preserved
// pending turn, untouched transcript, honest error — never silently sanitized.

import { describe, it, expect, vi } from 'vitest';
import Anthropic from '@anthropic-ai/sdk';
import {
  handleTurn,
  type ApiDeps,
  type ApiSessionDeps,
} from '../src/api/handlers';
import { initialContinuationState, type ContinuationState } from '../src/api/contract';
import {
  READY_FOR_REVIEW_MESSAGE,
  resolveCompletionAction,
} from '../src/modules/conversation/completion-judgment';
import {
  Interviewer,
  buildInterviewerPrompt,
  containsPromptScaffolding,
} from '../src/modules/conversation/interviewer';
import {
  INTERVIEWER_SYSTEM_PROMPT,
  INTERVIEWER_SYSTEM_PROMPT_WEB,
} from '../src/modules/conversation/interviewer-prompt';
import { AnthropicLlmClient } from '../src/shared/llm/anthropic-llm-client';
import { LlmConversationModule } from '../src/modules/conversation/conversation-module';
import { MockLlmClient } from '../src/shared/llm/mock-llm-client';
import type { LlmClient } from '../src/shared/llm/llm-client';

const LEAKED = "user: same power supply Write the assistant's next message:";

const state = (over: Partial<ContinuationState> = {}): ContinuationState => ({
  ...initialContinuationState(),
  ...over,
});

const withTurns = (...contents: string[]): ContinuationState =>
  state({ transcript: { turns: contents.map((content) => ({ role: 'user' as const, content })) } });

function session(over: Partial<ApiSessionDeps> = {}): ApiSessionDeps {
  return {
    nextTurn: async () => 'assistant reply',
    judge: async () => ({ done: false, sufficient: false }),
    extract: async () => {
      throw new Error('not under test');
    },
    recommend: async () => {
      throw new Error('not under test');
    },
    eligibility: async () => ({ eligible: true, blockers: [], catalogBlockers: [] }),
    ...over,
  };
}

const deps = (over: Partial<ApiDeps> = {}): ApiDeps => ({
  model: 'fake-model-for-tests',
  keyConfigured: true,
  session: session(),
  ...over,
});

// ---- blocker 1: structured readyForReview ----------------------------------------------------------

describe('web completion handoff — server-authoritative readyForReview', () => {
  it('a done+sufficient judgment answers with the authored neutral message and readyForReview:true', async () => {
    const nextTurn = vi.fn(async () => 'should not be called');
    const result = await handleTurn(
      deps({ session: session({ nextTurn, judge: async () => ({ done: true, sufficient: true }) }) }),
      { state: withTurns('that is everything, same power supply') },
    );
    const body = result.body as { ok: true; reply: string; state: ContinuationState };
    expect(body.ok).toBe(true);
    expect(body.reply).toBe(READY_FOR_REVIEW_MESSAGE);
    expect(body.state.readyForReview).toBe(true);
    // the transcript gains the neutral assistant turn — a real message, not scaffolding
    expect(body.state.transcript.turns.at(-1)).toEqual({ role: 'assistant', content: READY_FOR_REVIEW_MESSAGE });
  });

  it('the neutral wording never instructs typing "generate it" or "/done"', () => {
    expect(READY_FOR_REVIEW_MESSAGE).not.toMatch(/generate it/i);
    expect(READY_FOR_REVIEW_MESSAGE).not.toContain('/done');
    expect(READY_FOR_REVIEW_MESSAGE).toMatch(/requirements review|review requirements/i);
  });

  it('NO additional provider call is made on the terminating turn', async () => {
    const nextTurn = vi.fn(async () => 'x');
    await handleTurn(
      deps({ session: session({ nextTurn, judge: async () => ({ done: true, sufficient: true }) }) }),
      { state: withTurns('done') },
    );
    expect(nextTurn).not.toHaveBeenCalled();
  });

  it('a mid-interview turn stays readyForReview:false and calls the interviewer as before', async () => {
    const nextTurn = vi.fn(async () => 'next question');
    const result = await handleTurn(deps({ session: session({ nextTurn }) }), { state: withTurns('hello') });
    expect(nextTurn).toHaveBeenCalledOnce();
    expect((result.body as { state: ContinuationState }).state.readyForReview).toBe(false);
  });

  it('readyForReview derives from the SAME shared rule the CLI applies (resolveCompletionAction)', () => {
    expect(resolveCompletionAction({ done: true, sufficient: true }, false)).toBe('terminate');
    expect(resolveCompletionAction({ done: false, sufficient: false }, false)).toBe('continue');
  });

  it('the WEB interviewer prompt hands off to the Review action and never teaches typed commands', () => {
    expect(INTERVIEWER_SYSTEM_PROMPT_WEB).not.toMatch(/generate it/);
    expect(INTERVIEWER_SYSTEM_PROMPT_WEB).not.toContain('/done');
    expect(INTERVIEWER_SYSTEM_PROMPT_WEB).toMatch(/Review requirements/);
  });

  it('CLI behaviour is unchanged: the CLI prompt keeps its typed overrides byte-for-byte', () => {
    expect(INTERVIEWER_SYSTEM_PROMPT).toContain('type exactly: generate it');
    expect(INTERVIEWER_SYSTEM_PROMPT).toContain('/done');
    // and the folded builder still defaults to the CLI prompt (its own suite locks byte-compat)
    expect(buildInterviewerPrompt({ turns: [] })).toContain('type exactly: generate it');
  });
});

// ---- blocker 2: structured provider request + scaffold guard ---------------------------------------

describe('prompt scaffolding — structured Anthropic request', () => {
  function capturingClient() {
    const requests: Anthropic.MessageCreateParams[] = [];
    const sdk = {
      messages: {
        create: async (params: Anthropic.MessageCreateParams) => {
          requests.push(params);
          return {
            content: [{ type: 'text', text: 'Which board?' }],
            usage: { input_tokens: 1, output_tokens: 1 },
          };
        },
      },
    } as unknown as Anthropic;
    return { client: new AnthropicLlmClient({ client: sdk }), requests };
  }

  it('chat() puts the instructions in the SYSTEM field and the transcript as structured messages', async () => {
    const { client, requests } = capturingClient();
    await client.chat('SYSTEM RULES', [
      { role: 'assistant', content: 'What do you want to build?' },
      { role: 'user', content: 'same power supply' },
    ]);
    const req = requests[0] as Anthropic.MessageCreateParams & { system?: string };
    expect(req.system).toBe('SYSTEM RULES');
    const messages = req.messages;
    // structured turns, roles separated — the transcript rides as messages, never a folded string
    expect(messages.at(-1)).toEqual({ role: 'user', content: 'same power supply' });
    expect(messages.some((m) => m.role === 'assistant' && m.content === 'What do you want to build?')).toBe(true);
    const serialized = JSON.stringify(requests[0]);
    expect(serialized).not.toContain("Write the assistant's next message");
    expect(serialized).not.toContain('user: same power supply');
  });

  it('the Interviewer uses the chat path when the client offers it — no folded scaffold anywhere', async () => {
    const chat = vi.fn(async () => 'Which board?');
    const client: LlmClient = {
      complete: vi.fn(async () => {
        throw new Error('complete() must not be used when chat() exists');
      }),
      extractStructured: async <T,>(): Promise<T> => {
        throw new Error('unused');
      },
      chat,
    };
    const interviewer = new Interviewer(client);
    const reply = await interviewer.nextTurn({
      turns: [
        { role: 'assistant', content: 'Opening?' },
        { role: 'user', content: 'same power supply' },
      ],
    });
    expect(reply).toBe('Which board?');
    const [system, turns] = chat.mock.calls[0] as unknown as [string, { role: string; content: string }[]];
    expect(system).toContain('You are Fabricius');
    expect(system).not.toContain("Write the assistant's next message");
    expect(turns).toEqual([
      { role: 'assistant', content: 'Opening?' },
      { role: 'user', content: 'same power supply' },
    ]);
  });

  it('a chat-less client falls back to the legacy folded prompt (back-compat)', async () => {
    let captured = '';
    const client: LlmClient = {
      complete: async (prompt: string) => {
        captured = prompt;
        return 'ok';
      },
      extractStructured: async <T,>(): Promise<T> => {
        throw new Error('unused');
      },
    };
    await new Interviewer(client).nextTurn({ turns: [{ role: 'user', content: 'hi' }] });
    expect(captured).toContain('user: hi');
  });

  it('the #39 prompt-back and #49 failure note ride the chat path in the system text', async () => {
    const chat = vi.fn(async () => 'ok');
    const client: LlmClient = {
      complete: async () => 'unused',
      extractStructured: async <T,>(): Promise<T> => {
        throw new Error('unused');
      },
      chat,
    };
    const interviewer = new Interviewer(client);
    await interviewer.nextTurn({ turns: [{ role: 'user', content: 'x' }] }, 'the supply voltage');
    expect((chat.mock.calls[0] as unknown as [string])[0]).toContain('Still missing: the supply voltage');
    await interviewer.nextTurn({ turns: [{ role: 'user', content: 'x' }] }, undefined, ['reed-switch']);
    expect((chat.mock.calls[1] as unknown as [string])[0]).toContain('"reed-switch"');
  });
});

describe('fail-closed scaffolding guard', () => {
  it('recognizes the EXACT leaked live output and role-label scaffolding', () => {
    expect(containsPromptScaffolding(LEAKED)).toBe(true);
    expect(containsPromptScaffolding("Write the assistant's next message:")).toBe(true);
    expect(containsPromptScaffolding('user: I want a clock')).toBe(true);
    expect(containsPromptScaffolding('assistant: sure thing')).toBe(true);
  });

  it('passes genuine prose, including prose that MENTIONS users and assistants', () => {
    expect(containsPromptScaffolding('Which board do you have in mind?')).toBe(false);
    expect(containsPromptScaffolding('The user manual suggests 5V. What does the assistant board use?')).toBe(false);
    expect(containsPromptScaffolding('I will note: same power supply for both.')).toBe(false);
  });

  it('handleTurn rejects a scaffolded reply as model-output-invalid — never sanitized, never committed', async () => {
    const result = await handleTurn(
      deps({ session: session({ nextTurn: async () => LEAKED }) }),
      { state: withTurns('same power supply') },
    );
    expect(result.body).toMatchObject({ ok: false, error: { code: 'model-output-invalid' } });
    // nothing of the scaffold crosses the boundary, and no transcript is returned to overwrite state
    const serialized = JSON.stringify(result.body);
    expect(serialized).not.toContain("Write the assistant's next message");
    expect(serialized).not.toContain('user: same power supply');
    expect(result.body).not.toHaveProperty('state');
  });
});

// ---- blocker 3 (extraction half): the corrected conversation round-trips the power fields ----------

describe('power extraction round-trip (the ESP32 / four-alkaline-AA conversation)', () => {
  it('captures sourceVolts (chemistry, cells, range) and the transition claim through validation intact', async () => {
    const extracted = {
      projectType: 'other',
      mcu: { family: 'esp32' },
      supply: {
        railVolts: 3.3,
        source: 'battery',
        sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.3 },
        transitions: [{ toVolts: 3.3, via: 'board-intrinsic' }],
      },
      io: { digitalIn: 0, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 },
      functions: [],
      constraints: [{ kind: 'battery-powered', value: true }],
      notes: 'ESP32 wall clock on four alkaline AA cells, roughly 4.8-6.3 V; onboard regulator claimed for 3.3 V.',
    };
    const conversation = new LlmConversationModule(new MockLlmClient({ structured: extracted }));
    const req = await conversation.extract({ turns: [{ role: 'user', content: 'four alkaline AAs, 4.8 to 6.3 volts' }] });
    expect(req.supply.sourceVolts).toEqual({ chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.3 });
    expect(req.supply.transitions).toEqual([{ toVolts: 3.3, via: 'board-intrinsic' }]);
  });

  it('the extraction guidance REQUIRES the power fields for battery-powered designs', async () => {
    const { buildExtractionPrompt } = await import('../src/modules/conversation/conversation-module');
    const prompt = buildExtractionPrompt({ turns: [] });
    expect(prompt).toMatch(/battery powers the design.*sourceVolts|sourceVolts.*required/is);
  });
});
