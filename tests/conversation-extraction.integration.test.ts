// Env-gated real-model extraction behavior (#22, Surface B). These drive LlmConversationModule.extract()
// against the REAL AnthropicLlmClient so buildExtractionPrompt's power/voltage guidance is actually in the
// loop — the anthropic-llm-client integration test calls extractStructured with a hand-written prompt and
// would BYPASS the guidance. Self-skip without ANTHROPIC_API_KEY (module-scope HAS_KEY + it.skipIf), so CI
// stays hermetic (no network in CI). These env-gated cases are the ONLY proof the model actually sets
// railVolts to the LOGIC voltage and populates rails[]; the deterministic guidance-present + module-seam
// tests live in conversation.test.ts. Run them locally with a key to confirm real-model behavior.

import { describe, it, expect } from 'vitest';
import {
  LlmConversationModule,
  ExtractionValidationError,
  type Transcript,
} from '../src/modules/conversation/conversation-module';
import { AnthropicLlmClient } from '../src/shared/llm/anthropic-llm-client';
import { validateRequirements } from '../src/shared/models';
import { recoveryMessage } from '../src/application/interview-session';
import { makeCheckContext, constraintSupplyRail } from '../src/checks';
import { normalizeAttributeValue } from '../src/modules/search/normalize';
import type { Part, BillOfMaterials, Netlist, CheckContext, Requirements } from '../src/checks';

const HAS_KEY = !!process.env.ANTHROPIC_API_KEY;

/** Every rail voltage the design declares: the required scalar UNION any declared rails (mirrors the check). */
function railSet(req: Requirements): number[] {
  const declared = req.supply.railVolts === undefined ? [] : [req.supply.railVolts];
  return [...declared, ...(req.supply.rails ?? []).map((r) => r.volts)];
}

/** A minimal CheckContext: one 3.3V ESP32 in the BOM, the extracted `supply` — to prove the false-flag is gone. */
function esp32Ctx(req: Requirements): CheckContext {
  const n = normalizeAttributeValue('3.3 V');
  const esp32: Part = {
    mpn: 'ESP32-WROOM-32',
    manufacturer: 'Espressif',
    description: 'ESP32 module',
    category: 'mcu',
    provider: 'fixture',
    providerPartId: 'fx-esp32',
    attributes: [
      { key: 'supply_voltage', label: 'Voltage - Supply', rawValue: '3.3 V', value: n.value, unit: n.unit, displayValue: '3.3 V' },
    ],
  };
  const bom: BillOfMaterials = { lines: [{ mpn: esp32.mpn, provider: 'fixture', quantity: 1, role: 'part' }] };
  const netlist: Netlist = { components: [], nets: [] };
  return makeCheckContext({ requirements: req, bom, netlist, parts: new Map([[esp32.mpn, esp32]]) });
}

describe('LlmConversationModule.extract — real-model rail-awareness (env-gated; SKIPPED without ANTHROPIC_API_KEY)', () => {
  it.skipIf(!HAS_KEY)(
    'E1: "ESP32 powered over USB" extracts the 3.3V LOGIC rail (not flattened to 5) and does not flag the ESP32',
    async () => {
      const transcript: Transcript = {
        turns: [
          { role: 'user', content: 'I want an ESP32 that logs temperature. It is powered over USB.' },
          { role: 'assistant', content: 'Got it — an ESP32 temperature logger, USB powered.' },
        ],
      };
      const req = await new LlmConversationModule(new AnthropicLlmClient()).extract(transcript);
      // KEY assertion: the ESP32's 3.3V logic is represented, NOT flattened to the 5V USB input.
      expect(req.supply.railVolts).toBe(3.3);
      // End-to-end honesty: the rail-consuming check no longer false-flags the 3.3V ESP32 (the #35 bug).
      expect(constraintSupplyRail(esp32Ctx(req)).status).not.toBe('violated');
    },
    30000,
  );

  it.skipIf(!HAS_KEY)(
    'E2: a 5V strip alongside a 3.3V ESP32 yields BOTH rails (5 and 3.3) in the declared rail set',
    async () => {
      const transcript: Transcript = {
        turns: [
          { role: 'user', content: 'An ESP32 driving a WS2812B addressable LED strip. The strip needs 5V; the ESP32 is USB powered.' },
          { role: 'assistant', content: 'Understood — an ESP32 with a 5V WS2812B strip.' },
        ],
      };
      const req = await new LlmConversationModule(new AnthropicLlmClient()).extract(transcript);
      const rails = railSet(req);
      expect(rails).toContain(5);
      expect(rails).toContain(3.3);
    },
    30000,
  );

  it.skipIf(!HAS_KEY)(
    'E3: an all-3.3V design stays single-rail (railVolts 3.3, no spurious non-3.3 rail introduced)',
    async () => {
      const transcript: Transcript = {
        turns: [
          { role: 'user', content: 'An ESP32 with an I2C BME280 temperature sensor, USB powered. Everything runs at 3.3V.' },
          { role: 'assistant', content: 'Got it — an all-3.3V ESP32 + BME280 logger.' },
        ],
      };
      const req = await new LlmConversationModule(new AnthropicLlmClient()).extract(transcript);
      expect(req.supply.railVolts).toBe(3.3);
      for (const v of railSet(req)) expect(v).toBe(3.3); // backward-compatible single-rail
    },
    30000,
  );
});

// #42 Part 1 (Surface 2 behavioral proof): a requested part-class must surface as its function TAG —
// never only as an io count (the pots vanished as io.analogIn:3, the robot-arm run) and never as a
// nearest-tag mislabel (encoder->button, speaker->buzzer — the Warhammer run). The frozen-transcript
// shapes mirror the live runs that exposed each degradation.
describe('LlmConversationModule.extract — part-class tags (#42 Part 1; env-gated; SKIPPED without ANTHROPIC_API_KEY)', () => {
  it.skipIf(!HAS_KEY)(
    'E4: three pots for joint feedback extract the potentiometer TAG (not just io.analogIn)',
    async () => {
      const transcript: Transcript = {
        turns: [
          { role: 'user', content: 'A robot arm on an ESP32 with four servos, powered from a 12V supply with a 5V regulator.' },
          { role: 'assistant', content: 'Got it. How will you sense each joint position?' },
          { role: 'user', content: 'Three potentiometers, one per joint, for position feedback.' },
          { role: 'assistant', content: 'Understood — three pots on analog inputs for joint feedback.' },
        ],
      };
      const req = await new LlmConversationModule(new AnthropicLlmClient()).extract(transcript);
      expect(req.functions).toContain('potentiometer');
    },
    30000,
  );

  it.skipIf(!HAS_KEY)(
    'E5: a rotary encoder for setting the time extracts rotary-encoder (not the button mislabel)',
    async () => {
      const transcript: Transcript = {
        turns: [
          { role: 'user', content: 'An ESP32 desk clock with an OLED. I want to set the time by turning a rotary encoder that also has a push function.' },
          { role: 'assistant', content: 'Nice — a rotary encoder for menu navigation and setting the time.' },
        ],
      };
      const req = await new LlmConversationModule(new AnthropicLlmClient()).extract(transcript);
      expect(req.functions).toContain('rotary-encoder');
    },
    30000,
  );

  it.skipIf(!HAS_KEY)(
    'E6: a speaker through a PAM8302 amp extracts speaker AND audio-amplifier (not the buzzer mislabel)',
    async () => {
      const transcript: Transcript = {
        turns: [
          { role: 'user', content: 'An ESP32 sound machine: it plays chimes through a small speaker driven by a PAM8302 amplifier, USB powered.' },
          { role: 'assistant', content: 'Got it — audio out through a PAM8302 class-D amp into a speaker.' },
        ],
      };
      const req = await new LlmConversationModule(new AnthropicLlmClient()).extract(transcript);
      expect(req.functions).toContain('speaker');
      expect(req.functions).toContain('audio-amplifier');
    },
    30000,
  );
});

// #47 — extraction-failure recovery, real-model proof. The exact conversation shape that killed the live
// session: motor/driver parts with no tags (#46), so the model must either route them to notes (possibly
// via the one corrective retry) or fail — and a failure must be the TYPED recoverable error the session
// loop turns into a plain-language message. Both outcomes pass; any OTHER kind of rejection is the defect
// (it would escape the recoverable path). Never terminates the session, by construction.
describe('LlmConversationModule.extract — #47 recovery on the crash-run shape (env-gated; SKIPPED without ANTHROPIC_API_KEY)', () => {
  it.skipIf(!HAS_KEY)(
    'E7: the DC-motor + L298N shape either validates (the retry may fire) or rejects RECOVERABLY',
    async () => {
      const transcript: Transcript = {
        turns: [
          { role: 'user', content: 'A robot arm: three DC motors driven by two L298N motor driver boards, a joystick for control, and three potentiometers for joint feedback.' },
          { role: 'assistant', content: 'Got it. How is it powered, and any status indication?' },
          { role: 'user', content: 'A WS2812B strip for status. Power is USB for the ESP32 plus a separate 12V supply for the motors.' },
          { role: 'assistant', content: 'Understood — ESP32 on USB, motors on 12V, WS2812B status strip.' },
        ],
      };
      try {
        const req = await new LlmConversationModule(new AnthropicLlmClient()).extract(transcript);
        expect(validateRequirements(req).valid).toBe(true);
      } catch (err) {
        expect(err).toBeInstanceOf(ExtractionValidationError);
        // #49 sharpening: this shape's failure class is the invented tag, so any failure must NAME the
        // actual values (the union across attempts) — the recovery message composes from exactly these.
        const tags = (err as ExtractionValidationError).invalidTags;
        expect(tags.length).toBeGreaterThan(0);
        for (const tag of tags) {
          expect(recoveryMessage(tags, false)).toContain(`"${tag}"`);
        }
      }
    },
    60000, // up to two model calls (the corrective retry)
  );
});
