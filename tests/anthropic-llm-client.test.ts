// AnthropicLlmClient — the real LlmClient backend. Two test layers:
//   1. Network-free unit tests (run in CI): the anti-drift identity (the forced-tool schema IS the
//      ajv-validated object), construction guards, model default/override. Zero network, zero cost.
//   2. Env-gated integration tests: real Messages API calls exercising BOTH methods — the proof the
//      client genuinely called a model. They SELF-SKIP when ANTHROPIC_API_KEY is absent (it.skipIf), so
//      CI stays hermetic (no secret in CI → skipped, not failed). MockLlmClient remains the CI path.

import { describe, it, expect } from 'vitest';
import {
  AnthropicLlmClient,
  resolveSchema,
  SCHEMA_BY_NAME,
} from '../src/shared/llm/anthropic-llm-client';
import {
  requirementsSchema,
  completionJudgmentSchema,
  applyRequirementsDefaults,
  validateRequirements,
  type Requirements,
} from '../src/shared/models';

const HAS_KEY = !!process.env.ANTHROPIC_API_KEY;

describe('AnthropicLlmClient — schema resolution (anti-drift; network-free)', () => {
  it('resolves "Requirements" to the EXACT object ajv validates — referential identity', () => {
    // .toBe = same reference. This is the load-bearing guarantee: the forced-tool input_schema and the
    // ajv validator (which compiles requirementsSchema) can never diverge, because they are one object.
    expect(resolveSchema('Requirements')).toBe(requirementsSchema);
    expect(SCHEMA_BY_NAME.Requirements).toBe(requirementsSchema);
  });

  it('throws on an unregistered schema name (never a guessed/empty schema)', () => {
    expect(() => resolveSchema('NotARealSchema')).toThrow(/no schema registered/);
  });

  // #39: the same anti-drift lock for the completion-judgment schema — the forced-tool input_schema IS the
  // single-source object judgeCompletion narrows against.
  it('resolves "CompletionJudgment" to the single-source schema object — referential identity (#39)', () => {
    expect(resolveSchema('CompletionJudgment')).toBe(completionJudgmentSchema);
    expect(SCHEMA_BY_NAME.CompletionJudgment).toBe(completionJudgmentSchema);
  });
});

describe('AnthropicLlmClient — construction (network-free)', () => {
  it('throws clearly when no API key is available', () => {
    expect(() => new AnthropicLlmClient({ apiKey: '' })).toThrow(/ANTHROPIC_API_KEY/);
  });

  it('constructs with an explicit key (no network on construction)', () => {
    expect(() => new AnthropicLlmClient({ apiKey: 'sk-ant-test' })).not.toThrow();
  });

  it('defaults to Haiku 4.5 when no model option or env is set', () => {
    const prev = process.env.ANTHROPIC_MODEL;
    delete process.env.ANTHROPIC_MODEL;
    try {
      const client = new AnthropicLlmClient({ apiKey: 'sk-ant-test' });
      expect(client.model).toBe('claude-haiku-4-5-20251001');
    } finally {
      if (prev !== undefined) process.env.ANTHROPIC_MODEL = prev;
    }
  });

  it('respects the ANTHROPIC_MODEL env override (e.g. flip to Opus 4.8) with no code change', () => {
    const prev = process.env.ANTHROPIC_MODEL;
    process.env.ANTHROPIC_MODEL = 'claude-opus-4-8';
    try {
      const client = new AnthropicLlmClient({ apiKey: 'sk-ant-test' });
      expect(client.model).toBe('claude-opus-4-8');
    } finally {
      if (prev === undefined) {
        delete process.env.ANTHROPIC_MODEL;
      } else {
        process.env.ANTHROPIC_MODEL = prev;
      }
    }
  });
});

describe('AnthropicLlmClient — live model (env-gated; SKIPPED without ANTHROPIC_API_KEY)', () => {
  it.skipIf(!HAS_KEY)(
    'complete() returns non-empty text from a live model',
    async () => {
      const client = new AnthropicLlmClient();
      const out = await client.complete('Reply with exactly one word: pong');
      expect(typeof out).toBe('string');
      expect(out.trim().length).toBeGreaterThan(0);
    },
    30000,
  );

  it.skipIf(!HAS_KEY)(
    'extractStructured() yields a schema-valid Requirements via forced tool-use',
    async () => {
      const client = new AnthropicLlmClient();
      const prompt =
        'Design brief: I want an ESP32 temperature logger with a status LED. ' +
        'It runs on a 3.3V rail and is USB-powered.';
      const raw = await client.extractStructured<Partial<Requirements>>(prompt, 'Requirements');
      // Mirror LlmConversationModule.extract: defaults THEN validate (the conversation module owns this).
      const req = applyRequirementsDefaults(raw);
      const result = validateRequirements(req);
      expect(result.valid).toBe(true);
    },
    30000,
  );
});
