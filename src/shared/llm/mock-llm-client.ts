// MockLlmClient — deterministic fixture for tests. No network. Returns canned responses so the
// conversation/recommender contracts can be exercised without a live model (ADR-0005).

import type { LlmClient } from './llm-client';

export interface MockLlmConfig {
  complete?: string;
  structured?: unknown;
}

export class MockLlmClient implements LlmClient {
  constructor(private readonly config: MockLlmConfig = {}) {}

  complete(_prompt: string): Promise<string> {
    return Promise.resolve(this.config.complete ?? '');
  }

  extractStructured<T>(_prompt: string, _schemaName: string): Promise<T> {
    return Promise.resolve(this.config.structured as T);
  }
}
