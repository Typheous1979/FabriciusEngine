// DemoLlmClient (Phase 1 UX Foundation) — a DETERMINISTIC, network-free LlmClient for the offline demo
// runtime. Purpose-built (not the test MockLlmClient): it carries the demo script — a bike GPS tracker
// on a 5 V Arduino Uno — chosen deliberately so the REAL fail-closed power-safety path fires (the
// 3.3 V NEO-6M's rail tie is withheld and surfaced). `extractStructured` returns the scripted
// Requirements shape; the REAL LlmConversationModule still applies defaults + schema validation over it,
// so the genuine extraction path is exercised with zero network.

import type { LlmClient } from '../../shared/llm/llm-client';

const REPLIES = [
  'Nice — a bike GPS tracker. What board do you have, and how will it be powered?',
  "Got it: an Arduino Uno with a NEO-6M GPS module and a handlebar button. When you're ready, review the requirements.",
  'Anything else to add? Otherwise, review the requirements when ready.',
];

const SCRIPTED_REQUIREMENTS = {
  projectType: 'sensor-logger',
  mcu: { family: 'atmega328-arduino' },
  supply: { railVolts: 5, source: 'unspecified' },
  io: { digitalIn: 1, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 1 },
  functions: ['gps', 'button'],
  functionCounts: { gps: 1, button: 1 },
  constraints: [{ kind: 'budget', maxUsd: 40 }],
  notes:
    'Bike GPS tracker. Rider asked for a NEO-6M GPS module and one handlebar button; power source still undecided.',
};

export class DemoLlmClient implements LlmClient {
  private replyIndex = 0;

  complete(): Promise<string> {
    const reply = REPLIES[Math.min(this.replyIndex, REPLIES.length - 1)];
    this.replyIndex += 1;
    return Promise.resolve(reply);
  }

  extractStructured<T>(): Promise<T> {
    return Promise.resolve(structuredClone(SCRIPTED_REQUIREMENTS) as T);
  }
}
