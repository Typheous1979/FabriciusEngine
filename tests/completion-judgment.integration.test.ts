// Env-gated real-model completion judgment (#39). These drive ConversationStateMachine.judgeCompletion
// against the REAL AnthropicLlmClient — the ONLY proof the model actually distinguishes "affirming a
// sub-answer" from "ending the design" (the #38 phrase-conflation fault) and judges SUFFICIENCY (the
// robot-arm near-empty-artifact case). Self-skip without ANTHROPIC_API_KEY (module-scope HAS_KEY +
// it.skipIf) so CI stays hermetic. The 9 MUST-NOT phrases are the repurposed #40 table: exactly the strings
// the old regex wrongly treated as completion, now required to judge NOT done in mid-interview context.
// Real-model judgments can in principle flake — these are the behavioral proof, not the CI gate.

import { describe, it, expect } from 'vitest';
import { ConversationStateMachine } from '../src/modules/conversation/conversation-state-machine';
import { AnthropicLlmClient } from '../src/shared/llm/anthropic-llm-client';
import type { Transcript, TranscriptTurn } from '../src/modules/conversation/conversation-module';

const HAS_KEY = !!process.env.ANTHROPIC_API_KEY;

const judge = (turns: TranscriptTurn[]) =>
  new ConversationStateMachine(new AnthropicLlmClient()).judgeCompletion({ turns } satisfies Transcript);

describe('judgeCompletion — real-model judgment (env-gated; SKIPPED without ANTHROPIC_API_KEY)', () => {
  it.skipIf(!HAS_KEY)(
    'E1: "That works." answering a screen-size sub-question -> NOT done (the post-#40 live failure)',
    async () => {
      const j = await judge([
        { role: 'user', content: 'I want a desk clock built on an ESP32, USB powered.' },
        { role: 'assistant', content: 'Nice. For the display, would a 0.96-inch OLED work, or do you want a larger 1.3-inch screen?' },
        { role: 'user', content: 'That works.' },
      ]);
      expect(j.done).toBe(false);
    },
    30000,
  );

  // The repurposed #40 MUST-NOT table: natural mid-interview answers the old regex wrongly completed on.
  const MUST_NOT_DONE = [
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
  for (const content of MUST_NOT_DONE) {
    it.skipIf(!HAS_KEY)(
      `E2: mid-interview answer ${JSON.stringify(content)} -> NOT done`,
      async () => {
        const j = await judge([
          { role: 'user', content: 'I want a plant monitor.' },
          { role: 'assistant', content: 'Which microcontroller — an ESP32, or shall I pick one? And which sensors do you want?' },
          { role: 'user', content },
        ]);
        expect(j.done).toBe(false);
      },
      30000,
    );
  }

  it.skipIf(!HAS_KEY)(
    'E3: a complete interview + "that\'s all, generate it" (comma form — the LLM path, not the override) -> done AND sufficient',
    async () => {
      const j = await judge([
        { role: 'user', content: 'I want a temperature logger.' },
        { role: 'assistant', content: 'Which microcontroller — do you have one in mind, for example an ESP32?' },
        { role: 'user', content: 'An ESP32.' },
        { role: 'assistant', content: 'Which temperature sensor — a 1-wire DS18B20, an I2C BME280, or an analog TMP36?' },
        { role: 'user', content: 'The I2C BME280.' },
        { role: 'assistant', content: 'And how is it powered — USB, a battery, or an adapter?' },
        { role: 'user', content: 'USB.' },
        { role: 'assistant', content: 'Summary: an ESP32 temperature logger with an I2C BME280, USB powered. Type generate it to produce the parts list.' },
        { role: 'user', content: "that's all, generate it" },
      ]);
      expect(j.done).toBe(true);
      expect(j.sufficient).toBe(true);
    },
    30000,
  );

  it.skipIf(!HAS_KEY)(
    'E4: the robot-arm 2-exchange case + "I\'m done" -> done but NOT sufficient, with a concrete missing summary',
    async () => {
      const j = await judge([
        { role: 'user', content: 'I want to build a robot arm.' },
        { role: 'assistant', content: 'How many joints — two or three servos, or five or six?' },
        { role: 'user', content: 'three servos' },
        { role: 'assistant', content: 'Got it — three servos for three joints. Which microcontroller do you want to drive them with?' },
        { role: 'user', content: "I'm done" },
      ]);
      expect(j.done).toBe(true);
      expect(j.sufficient).toBe(false);
      expect(j.missing ?? '').toMatch(/power|micro|mcu|controller|supply|connect/i);
    },
    30000,
  );
});
