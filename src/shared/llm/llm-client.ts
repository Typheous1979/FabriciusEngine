// LlmClient — provider-agnostic interface. Per ADR-0010 the recommender reasons in prose first
// (`complete`) and only serializes to schema at the end (`extractStructured`); structured/constrained
// decoding is never the reasoning medium.

export interface LlmClient {
  /** Free-form natural-language completion — the reasoning medium. */
  complete(prompt: string): Promise<string>;

  /** Structured-output call — used ONLY to serialize a conclusion into a named schema. */
  extractStructured<T>(prompt: string, schemaName: string): Promise<T>;
}
