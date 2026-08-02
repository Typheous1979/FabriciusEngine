// LlmClient — provider-agnostic interface. Per ADR-0010 the recommender reasons in prose first
// (`complete`) and only serializes to schema at the end (`extractStructured`); structured/constrained
// decoding is never the reasoning medium.

/** A conversational turn as the chat capability sees it — structurally TranscriptTurn, declared here
 *  so shared/llm never imports upward from modules/. */
export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface LlmClient {
  /** Free-form natural-language completion — the reasoning medium. */
  complete(prompt: string): Promise<string>;

  /** Structured-output call — used ONLY to serialize a conclusion into a named schema. */
  extractStructured<T>(prompt: string, schemaName: string): Promise<T>;

  /**
   * OPTIONAL structured conversation (the prompt-scaffolding fix): system instructions travel in the
   * provider's SYSTEM field and each transcript turn as a structured user/assistant message — the
   * folded "user: …\nassistant: …\nWrite the assistant's next message:" scaffold does not exist on
   * this path, so the model cannot echo it. Callers fall back to complete() when absent (older
   * fixtures/stubs); the real client implements it.
   */
  chat?(system: string, turns: ChatTurn[]): Promise<string>;
}
