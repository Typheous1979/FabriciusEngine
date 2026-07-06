import { describe, it, expect } from 'vitest';
import {
  LlmConversationModule,
  buildExtractionPrompt,
  type Transcript,
} from '../src/modules/conversation/conversation-module';
import { MockLlmClient } from '../src/shared/llm/mock-llm-client';
import { applyRequirementsDefaults, type Requirements } from '../src/shared/models';

const transcript: Transcript = {
  turns: [
    { role: 'user', content: 'I want to log temperature with an ESP32 over wifi, USB powered.' },
    { role: 'assistant', content: 'Got it — an ESP32 temperature logger.' },
  ],
};

describe('LlmConversationModule.extract', () => {
  it('extracts Requirements from a frozen transcript (equality + containment)', async () => {
    const structured: Partial<Requirements> = {
      projectType: 'sensor-logger',
      mcu: { family: 'esp32' },
      supply: { railVolts: 5, source: 'usb' },
      functions: ['temperature', 'wifi'],
    };
    const mod = new LlmConversationModule(new MockLlmClient({ structured }));

    const req = await mod.extract(transcript);

    // Equality on the fully-defaulted object — the deterministic extraction assertion.
    expect(req).toEqual(applyRequirementsDefaults(structured));
    // Containment assertions.
    expect(req.functions).toContain('temperature');
    expect(req.projectType).toBe('sensor-logger');
    expect(req.io.i2c).toBe(0); // defaulted
  });

  it('throws when the extracted object fails structural validation', async () => {
    const mod = new LlmConversationModule(new MockLlmClient({ structured: { projectType: 'nonsense' } }));
    await expect(mod.extract(transcript)).rejects.toThrow(/validation/);
  });

  // #22 (Surface B seam): a multi-rail extraction must survive the module's defaults+validation seam with
  // `rails` intact. models.test.ts asserts the schema accepts multi-rail in isolation; THIS asserts the
  // module path (applyRequirementsDefaults preserving `rails`, then validateRequirements) carries it through.
  it('#22 carries a multi-rail extraction through defaults+validation (rails preserved)', async () => {
    const structured: Partial<Requirements> = {
      projectType: 'indicator-display',
      mcu: { family: 'esp32' },
      supply: { railVolts: 3.3, source: 'usb', rails: [{ volts: 5 }, { volts: 3.3 }] },
      functions: ['addressable-led-strip'],
    };
    const mod = new LlmConversationModule(new MockLlmClient({ structured }));

    const req = await mod.extract(transcript);

    expect(req.supply.rails).toEqual([{ volts: 5 }, { volts: 3.3 }]);
    expect(req.supply.railVolts).toBe(3.3);
    expect(req).toEqual(applyRequirementsDefaults(structured));
  });

  // #22 back-compat: a single-rail ESP32-on-USB extraction (railVolts = the 3.3V LOGIC voltage, no `rails`)
  // stays byte-shape-identical to the pre-#22 / eval-JSON shape — the common case must not grow a `rails[]`.
  it('#22 single-rail ESP32-on-USB stays backward-compatible (no rails[])', async () => {
    const structured: Partial<Requirements> = {
      projectType: 'sensor-logger',
      mcu: { family: 'esp32' },
      supply: { railVolts: 3.3, source: 'usb' },
      functions: ['temperature'],
    };
    const mod = new LlmConversationModule(new MockLlmClient({ structured }));

    const req = await mod.extract(transcript);

    expect(req.supply.railVolts).toBe(3.3);
    expect(req.supply.rails).toBeUndefined();
  });
});

// #22 (Surface B): the extraction prompt must carry the input-vs-logic voltage guidance so the model sets
// railVolts to the LOGIC voltage and populates rails[] for genuine multi-rail designs. This is the
// deterministic anchor for our code's contribution (the model's actual rails-population is proven by the
// env-gated real-model tests in conversation-extraction.integration.test.ts).
describe('buildExtractionPrompt — power/voltage guidance (#22)', () => {
  it('includes the input-vs-logic voltage guidance and still threads the transcript body', () => {
    const prompt = buildExtractionPrompt(transcript);
    expect(prompt).toMatch(/logic voltage/i);
    expect(prompt).toMatch(/rails/);
    // Regression guard: the transcript body is still threaded into the prompt.
    expect(prompt).toContain('log temperature with an ESP32 over wifi, USB powered');
  });
});

// #42 Part 1 (Surface 2): the extraction prompt must carry the parts/function-tag rules so a requested
// part is never captured ONLY as an io count — io-only requirements bypass omission detection (the #42
// blind spot). This is the deterministic anchor for our code's contribution; the model's actual tagging
// behavior is proven by the env-gated tests in conversation-extraction.integration.test.ts.
describe('buildExtractionPrompt — parts/function-tag guidance (#42 Part 1)', () => {
  it('includes the part-representation rules and still carries the #22 power block + transcript body', () => {
    const prompt = buildExtractionPrompt(transcript);
    // #50 revision: representation is tag-OR-notes (a tag only for parts genuinely of that kind — the
    // adversary-found reed->button flattening retired the old nearest-honest-tag instruction).
    expect(prompt).toContain('MUST be represented');
    expect(prompt).toContain('NEVER substitute');
    expect(prompt).toContain('record the part verbatim in notes');
    // the #22 power guidance coexists (this block is additive)
    expect(prompt).toMatch(/logic voltage/i);
    // Regression guard: the transcript body is still threaded into the prompt.
    expect(prompt).toContain('log temperature with an ESP32 over wifi, USB powered');
  });
});
