// Interviewer — assistant-turn generation. MECHANICS ONLY, network-free (MockLlmClient / a capturing
// spy). This deliberately does NOT assert the wording/quality of INTERVIEWER_SYSTEM_PROMPT — that is
// human-judgment tuned live (SPEC §4: "looks right has no oracle"). It asserts only that the assistant
// turn IS the model's text and that the system prompt + transcript are folded into the complete() call.

import { describe, it, expect } from 'vitest';
import { Interviewer, buildInterviewerPrompt } from '../src/modules/conversation/interviewer';
import { INTERVIEWER_SYSTEM_PROMPT } from '../src/modules/conversation/interviewer-prompt';
import { MockLlmClient } from '../src/shared/llm/mock-llm-client';
import type { LlmClient } from '../src/shared/llm/llm-client';
import type { Transcript } from '../src/modules/conversation/conversation-module';

const transcript: Transcript = {
  turns: [
    { role: 'assistant', content: 'What do you want to build?' },
    { role: 'user', content: 'A soil moisture logger with an OLED.' },
  ],
};

describe('Interviewer — mechanics (network-free)', () => {
  it("returns the model's text as the assistant turn (the complete() medium)", async () => {
    const interviewer = new Interviewer(
      new MockLlmClient({ complete: 'Which moisture sensor — analog or I²C?' }),
    );
    expect(await interviewer.nextTurn(transcript)).toBe('Which moisture sensor — analog or I²C?');
  });

  it('folds the system prompt AND the transcript into the single complete() prompt', async () => {
    let captured = '';
    const spy: LlmClient = {
      async complete(prompt: string): Promise<string> {
        captured = prompt;
        return 'ok';
      },
      async extractStructured<T>(_prompt: string, _schemaName: string): Promise<T> {
        return undefined as T;
      },
    };
    await new Interviewer(spy).nextTurn(transcript);
    // the system prompt reaches the model verbatim...
    expect(captured).toContain(INTERVIEWER_SYSTEM_PROMPT);
    // ...and so does the human's stated fact, role-labeled (so extraction reflects stated intent)
    expect(captured).toContain('A soil moisture logger with an OLED.');
    expect(captured).toContain('user:');
  });

  it('buildInterviewerPrompt folds the full system prompt + a role-labeled transcript', () => {
    const prompt = buildInterviewerPrompt(transcript);
    expect(prompt).toContain(INTERVIEWER_SYSTEM_PROMPT);
    expect(prompt).toContain('assistant: What do you want to build?');
    expect(prompt).toContain('user: A soil moisture logger with an OLED.');
  });
});
