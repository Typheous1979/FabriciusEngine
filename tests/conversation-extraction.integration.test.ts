// Env-gated real-model extraction behavior (#22, Surface B). These drive LlmConversationModule.extract()
// against the REAL AnthropicLlmClient so buildExtractionPrompt's power/voltage guidance is actually in the
// loop — the anthropic-llm-client integration test calls extractStructured with a hand-written prompt and
// would BYPASS the guidance. Self-skip without ANTHROPIC_API_KEY (module-scope HAS_KEY + it.skipIf), so CI
// stays hermetic (no network in CI). These env-gated cases are the ONLY proof the model actually sets
// railVolts to the LOGIC voltage and populates rails[]; the deterministic guidance-present + module-seam
// tests live in conversation.test.ts. Run them locally with a key to confirm real-model behavior.

import { describe, it, expect } from 'vitest';
import { LlmConversationModule, type Transcript } from '../src/modules/conversation/conversation-module';
import { AnthropicLlmClient } from '../src/shared/llm/anthropic-llm-client';
import { makeCheckContext, constraintSupplyRail } from '../src/checks';
import { normalizeAttributeValue } from '../src/modules/search/normalize';
import type { Part, BillOfMaterials, Netlist, CheckContext, Requirements } from '../src/checks';

const HAS_KEY = !!process.env.ANTHROPIC_API_KEY;

/** Every rail voltage the design declares: the required scalar UNION any declared rails (mirrors the check). */
function railSet(req: Requirements): number[] {
  return [req.supply.railVolts, ...(req.supply.rails ?? []).map((r) => r.volts)];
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
