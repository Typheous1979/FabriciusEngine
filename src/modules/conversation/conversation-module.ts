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
  return `Extract a Requirements object from this design conversation.\n\n${body}`;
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
