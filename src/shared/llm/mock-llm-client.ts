// MockLlmClient — deterministic fixture for tests. No network. Returns canned responses so the
// conversation/recommender contracts can be exercised without a live model (ADR-0005).

import type { ChatTurn, LlmClient } from './llm-client';

export interface MockLlmConfig {
  complete?: string;
  structured?: unknown;
  /** #47: per-call structured responses, consumed in order; falls back to `structured` when exhausted —
   * lets a test model invalid-then-valid extraction (the corrective-retry shape). */
  structuredSequence?: unknown[];
}

export class MockLlmClient implements LlmClient {
  /** #47: every extractStructured prompt in call order — asserts corrective-guidance threading. */
  readonly extractPrompts: string[] = [];
  /** Structured-chat capture (the scaffolding fix): every chat() call's system + turns. */
  readonly chatCalls: { system: string; turns: ChatTurn[] }[] = [];
  private readonly queue: unknown[];

  constructor(private readonly config: MockLlmConfig = {}) {
    this.queue = [...(config.structuredSequence ?? [])];
  }

  complete(_prompt: string): Promise<string> {
    return Promise.resolve(this.config.complete ?? '');
  }

  /** Mirrors the real client's structured-chat path; answers with the same canned completion. */
  chat(system: string, turns: ChatTurn[]): Promise<string> {
    this.chatCalls.push({ system, turns: turns.map((t) => ({ ...t })) });
    return Promise.resolve(this.config.complete ?? '');
  }

  extractStructured<T>(prompt: string, _schemaName: string): Promise<T> {
    this.extractPrompts.push(prompt);
    if (this.queue.length > 0) {
      return Promise.resolve(this.queue.shift() as T);
    }
    return Promise.resolve(this.config.structured as T);
  }
}
