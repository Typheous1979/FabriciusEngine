// AnthropicLlmClient — the real LlmClient backend. Two test layers:
//   1. Network-free unit tests (run in CI): the anti-drift identity (the forced-tool schema IS the
//      ajv-validated object), construction guards, model default/override. Zero network, zero cost.
//   2. Env-gated integration tests: real Messages API calls exercising BOTH methods — the proof the
//      client genuinely called a model. They SELF-SKIP when ANTHROPIC_API_KEY is absent (it.skipIf), so
//      CI stays hermetic (no secret in CI → skipped, not failed). MockLlmClient remains the CI path.

import { describe, it, expect } from 'vitest';
import type Anthropic from '@anthropic-ai/sdk';
import {
  AnthropicLlmClient,
  resolveSchema,
  SCHEMA_BY_NAME,
} from '../src/shared/llm/anthropic-llm-client';
import { UsageMeter } from '../src/shared/llm/usage-meter';
import {
  requirementsSchema,
  completionJudgmentSchema,
  adversaryVerdictSchema,
  triageVerdictSchema,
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

  // M7 Layer 3: the adversary judge's verdict schema — internal like CompletionJudgment, same lock.
  it('resolves "AdversaryVerdict" to the single-source schema object — referential identity (M7 L3)', () => {
    expect(resolveSchema('AdversaryVerdict')).toBe(adversaryVerdictSchema);
    expect(SCHEMA_BY_NAME.AdversaryVerdict).toBe(adversaryVerdictSchema);
  });

  // M7 Layer 4: the verifier pass's triage bucket — same lock.
  it('resolves "TriageVerdict" to the single-source schema object — referential identity (M7 L4)', () => {
    expect(resolveSchema('TriageVerdict')).toBe(triageVerdictSchema);
    expect(SCHEMA_BY_NAME.TriageVerdict).toBe(triageVerdictSchema);
  });
});

// M7 Layer 3: the meter seam — observation-only, network-free via the injectable `client` option. Before
// this, message.usage was DISCARDED on both methods; these lock that every call books its real usage.
describe('AnthropicLlmClient — usage metering (network-free)', () => {
  function fakeAnthropic(content: Anthropic.ContentBlock[]): Anthropic {
    return {
      messages: {
        create: () =>
          Promise.resolve({
            content,
            stop_reason: 'end_turn',
            usage: { input_tokens: 123, output_tokens: 45 },
          }),
      },
    } as unknown as Anthropic;
  }

  it('complete() books its usage into the attached meter (model + raw tokens)', async () => {
    const meter = new UsageMeter();
    const client = new AnthropicLlmClient({
      client: fakeAnthropic([{ type: 'text', text: 'hi', citations: null } as Anthropic.ContentBlock]),
      model: 'claude-haiku-4-5-20251001',
      meter,
    });
    await client.complete('x');

    expect(meter.grandTotal()).toMatchObject({ inputTokens: 123, outputTokens: 45 });
    expect(meter.perModel()['claude-haiku-4-5-20251001']).toMatchObject({ inputTokens: 123, priced: true });
  });

  it('extractStructured() books its usage too — the per-turn judgments are the hidden multiplier', async () => {
    const meter = new UsageMeter();
    const client = new AnthropicLlmClient({
      client: fakeAnthropic([
        { type: 'tool_use', id: 't1', name: 'extract_completionjudgment', input: { done: false, sufficient: false } } as Anthropic.ContentBlock,
      ]),
      model: 'claude-haiku-4-5-20251001',
      meter,
    });
    await client.extractStructured('x', 'CompletionJudgment');

    expect(meter.grandTotal()).toMatchObject({ inputTokens: 123, outputTokens: 45 });
  });

  it('no meter attached -> behavior byte-identical (nothing recorded, nothing thrown)', async () => {
    const client = new AnthropicLlmClient({
      client: fakeAnthropic([{ type: 'text', text: 'hi', citations: null } as Anthropic.ContentBlock]),
    });
    await expect(client.complete('x')).resolves.toBe('hi');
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
