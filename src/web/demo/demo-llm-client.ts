// DemoLlmClient (Phase 1 UX Foundation) — a DETERMINISTIC, network-free LlmClient for the offline demo
// runtime. Purpose-built (not the test MockLlmClient): it carries the demo script — the fixed
// "Bike GPS Tracker" scenario on a 5 V Arduino Uno — chosen deliberately so the REAL fail-closed
// power-safety path fires (the 3.3 V NEO-6M's rail tie is withheld and surfaced). `extractStructured`
// returns the scripted Requirements shape; the REAL LlmConversationModule still applies defaults +
// schema validation over it, so the genuine extraction path is exercised with zero network. Power is
// EXPLICIT in the scenario (USB power bank, the Uno's 5 V rail) so no blocking-unresolved gate stops
// the operator from reaching the Design Result.

import type { LlmClient } from '../../shared/llm/llm-client';

export const DEMO_SCENARIO_NAME = 'Bike GPS Tracker';
export const DEMO_SCENARIO_DESCRIPTION =
  'A fixed scenario: a bike GPS tracker with one handlebar button on an Arduino Uno, powered from a USB power bank.';

/** The scripted assistant replies, by assistant-turn index. */
export const DEMO_REPLIES = [
  'Nice — a bike GPS tracker. What board will you use, and how will it be powered?',
  "Got it: an Arduino Uno powered from a USB power bank on its 5 V rail, with a NEO-6M GPS module and a handlebar button. When you're ready, review the requirements.",
  'Anything else to add? Otherwise, review the requirements when ready.',
] as const;

/** The guided user choices, by user-turn index — the ONLY supported inputs in this fixed scenario. */
export const DEMO_GUIDED_REPLIES: readonly string[][] = [
  ['I want a bike GPS tracker with a button, on an Arduino Uno'],
  ["It runs from a USB power bank on the Uno's 5 V rail", 'That covers it — ready to review'],
  ['That covers it — ready to review'],
];

const SCRIPTED_REQUIREMENTS = {
  projectType: 'sensor-logger',
  mcu: { family: 'atmega328-arduino' },
  supply: { railVolts: 5, source: 'usb' },
  io: { digitalIn: 1, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 1 },
  functions: ['gps', 'button'],
  functionCounts: { gps: 1, button: 1 },
  constraints: [{ kind: 'budget', maxUsd: 40 }],
  notes:
    'Bike GPS tracker. Rider asked for a NEO-6M GPS module and one handlebar button; powered from a USB power bank on the 5 V rail.',
};

export class DemoLlmClient implements LlmClient {
  private replyIndex = 0;

  complete(): Promise<string> {
    const reply = DEMO_REPLIES[Math.min(this.replyIndex, DEMO_REPLIES.length - 1)];
    this.replyIndex += 1;
    return Promise.resolve(reply);
  }

  extractStructured<T>(): Promise<T> {
    return Promise.resolve(structuredClone(SCRIPTED_REQUIREMENTS) as T);
  }
}
