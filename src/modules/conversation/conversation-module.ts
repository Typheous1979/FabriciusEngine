// ConversationModule — extracts a typed Requirements object from a transcript (ADR-0001). The
// extraction is the conversation↔recommender seam; it is tested on FROZEN transcripts by
// equality/containment (ADR-0005), not by an LLM judge. v1 extraction delegates structuring to the
// LlmClient and then applies defaults + structural validation.

import type { LlmClient } from '../../shared/llm/llm-client';
import { applyRequirementsDefaults, validateRequirements, type Requirements } from '../../shared/models';

export interface TranscriptTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface Transcript {
  turns: TranscriptTurn[];
}

export interface ConversationModule {
  extract(transcript: Transcript): Promise<Requirements>;
}

export function buildExtractionPrompt(transcript: Transcript): string {
  const body = transcript.turns.map((t) => `${t.role}: ${t.content}`).join('\n');
  // #22 Surface B — power/voltage guidance. The schema alone (rails?: Rail[]) does not tell the model that
  // supply.railVolts is the MCU's LOGIC voltage, not the INPUT voltage; without this, "ESP32 over USB"
  // flattens to railVolts:5 and the 3.3V ESP32 false-flags (the #35 bug). This teaches logic-vs-input and
  // when to populate rails[]. Single-voltage designs stay single-rail (no rails[]) — the common case, and
  // the shape the 34 frozen eval JSONs use.
  // #42 Part 1 — parts/function-tag guidance: a requested part captured ONLY as an io count is invisible to
  // omission detection (coverage + job-fitness quantify over TAGS), so every requested part must become a tag.
  return `Extract a Requirements object from this design conversation.

Power/voltage guidance:
- supply.railVolts is the microcontroller's LOGIC voltage — the voltage the MCU and its logic-level peripherals actually run at — which is NOT necessarily the input/supply voltage. An ESP32 or Raspberry Pi Pico plugged into 5V USB runs its logic at 3.3V (onboard regulator), so railVolts is 3.3, not 5. A classic Arduino Uno runs at 5V logic. Set railVolts to the logic voltage, never to the input voltage when they differ.
- When the design genuinely needs more than one voltage rail — for example a 5V peripheral such as a WS2812B strip or a servo alongside a 3.3V-logic microcontroller — populate supply.rails[] with each distinct rail (for example [{ "volts": 5 }, { "volts": 3.3 }]). Only add rails[] when a real second-voltage consumer exists; do not invent one.
- When everything in the design runs at a single voltage (for example a bare ESP32 on USB, or an all-3.3V sensor design), leave rails out entirely and set railVolts to that one logic voltage. This is the common case.

Parts and function-tag guidance:
- Every physical part or component the person requested or agreed to MUST appear in functions[] as a function tag. The io counts describe PIN USAGE and NEVER substitute for representing a part — a part captured only as an io count silently disappears from the parts list.
- Example: three potentiometers for joint feedback -> functions[] includes "potentiometer" (io.analogIn may also be 3; the count complements the tag, never replaces it).
- When no tag exactly names a requested part, use the closest tag ONLY if the part genuinely is one of that kind; if nothing fits, still choose the nearest honest tag and record the exact part in notes — never let a requested part become only a number.
- Do not drop a tag because you doubt the catalog has such a part — unavailable parts are reported honestly downstream; represent what was requested.

Conversation:
${body}`;
}

export class LlmConversationModule implements ConversationModule {
  constructor(private readonly llm: LlmClient) {}

  async extract(transcript: Transcript): Promise<Requirements> {
    const prompt = buildExtractionPrompt(transcript);
    const raw = await this.llm.extractStructured<Partial<Requirements>>(prompt, 'Requirements');
    const req = applyRequirementsDefaults(raw);
    const result = validateRequirements(req);
    if (!result.valid) {
      throw new Error(`Requirements extraction failed validation: ${result.errors.join('; ')}`);
    }
    return req;
  }
}
