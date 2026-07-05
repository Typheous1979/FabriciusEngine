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

  // #39 sufficiency prompt-back: the missing summary from the completion judgment reaches the interviewer's
  // next turn as a one-turn instruction (ask about the biggest gap instead of generating).
  it('threads the missing summary into the complete() prompt on a prompt-back (#39)', async () => {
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
    await new Interviewer(spy).nextTurn(transcript, 'how the project is powered');
    expect(captured).toContain('Still missing: how the project is powered');
    expect(captured).toContain('signaled they want to finish');
    expect(captured).toContain('Do not generate');
  });

  // Back-compat lock: without `missing` the built prompt is BYTE-IDENTICAL to the pre-#39 shape and carries
  // no prompt-back text (so ordinary turns are unchanged).
  it('buildInterviewerPrompt without missing is byte-identical and has no prompt-back text (#39)', () => {
    const plain = buildInterviewerPrompt(transcript);
    expect(buildInterviewerPrompt(transcript, undefined)).toBe(plain);
    expect(plain).not.toContain('Still missing');
    expect(plain).not.toContain('signaled they want to finish');
  });
});

// #49 gap 2 — the interviewer must never be blind to an extraction failure: when the user asked "What
// parts are not fitting?" the model GUESSED about system state it cannot observe (confabulation risk,
// worst for novices). The failure now reaches the next interviewer turn as a system note — with the
// honesty constraint IN the note: state only what the system reported, never speculate about other
// causes, never promise the parts will appear in the parts list.
describe('buildInterviewerPrompt — the extraction-failure system note (#49)', () => {
  it('names the failed values and carries the honesty constraint verbatim, after the transcript body', () => {
    const prompt = buildInterviewerPrompt(transcript, undefined, ['motor-dc', 'motor-driver']);
    expect(prompt).toContain('FAILED validation');
    expect(prompt).toContain('"motor-dc"');
    expect(prompt).toContain('"motor-driver"');
    expect(prompt).toContain('state only what this note reports');
    expect(prompt).toContain('Never speculate about other causes');
    expect(prompt).toContain('never promise these parts will appear in the parts list');
    // system-side, not dialogue: the note sits AFTER the conversation body
    expect(prompt.indexOf('FAILED validation')).toBeGreaterThan(prompt.indexOf('A soil moisture logger'));
  });

  it('values-unknown variant: the note still informs, without inventing values', () => {
    const prompt = buildInterviewerPrompt(transcript, undefined, []);
    expect(prompt).toContain('FAILED validation');
    expect(prompt).toContain('could not determine which specific parts');
    expect(prompt).toContain('Never speculate about other causes');
  });

  it('threads through Interviewer.nextTurn to the complete() call', async () => {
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
    await new Interviewer(spy).nextTurn(transcript, undefined, ['motor-dc']);
    expect(captured).toContain('"motor-dc"');
    expect(captured).toContain('FAILED validation');
  });

  it('back-compat: without the parameter the prompt is byte-identical and note-free', () => {
    const plain = buildInterviewerPrompt(transcript);
    expect(buildInterviewerPrompt(transcript, undefined, undefined)).toBe(plain);
    expect(plain).not.toContain('FAILED validation');
  });
});
