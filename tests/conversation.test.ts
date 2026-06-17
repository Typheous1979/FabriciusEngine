import { describe, it, expect } from 'vitest';
import { LlmConversationModule, type Transcript } from '../src/modules/conversation/conversation-module';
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
});
