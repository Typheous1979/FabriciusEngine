// The API handlers + the node:http routing layer (Phase 1 local runtime bridge). Everything here is
// proved WITHOUT a socket, WITHOUT a network call and WITHOUT a credential: the handlers are pure over
// injected seams, and `route`/`checkOutbound` are exported so transport behavior is testable too.
//
// The properties under test are the ones that would hurt if they were wrong:
//   - a keyless server still answers /api/capabilities, and its LLM endpoints answer no-api-key;
//   - malformed and oversized input is refused BEFORE any provider seam is touched;
//   - a provider failure is REDACTED — no payload, no stack, no environment, no key;
//   - a recoverable extraction failure carries the rejected values, the honest recovery wording, and
//     the continuation state, so the browser never loses the conversation;
//   - nothing in the turn or extract path can generate a recommendation;
//   - the SERVER composes the canonical presentation models.

import { describe, it, expect, vi } from 'vitest';
import Anthropic from '@anthropic-ai/sdk';
import {
  handleCapabilities,
  handleExtract,
  handleGenerate,
  handleTurn,
  classifyProviderError,
  type ApiDeps,
  type ApiSessionDeps,
} from '../src/api/handlers';
import { route, checkOutbound } from '../src/api/server';
import { buildApiDeps } from '../src/api/runtime-deps';
import { initialContinuationState, MAX_TRANSCRIPT_TURNS, type ContinuationState } from '../src/api/contract';
import { ExtractionValidationError } from '../src/modules/conversation/conversation-module';
import { AnthropicLlmClient } from '../src/shared/llm/anthropic-llm-client';
import { applyRequirementsDefaults } from '../src/shared/models';
import { assessGenerationEligibility } from '../src/application/generation-eligibility';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import type { RecommendationResult } from '../src/modules/recommend/recommender';

const FAKE_KEY = 'sk-ant-THIS-IS-NOT-A-REAL-KEY-0123456789';

// A RESOLVED fixture: the generate endpoint refuses to design over unresolved power/controller
// information, so the happy-path fixture must actually pin those (an unresolved one is used below to
// prove the gate).
const requirements = applyRequirementsDefaults({
  functions: ['button'],
  mcu: { family: 'atmega328-arduino' },
  supply: { railVolts: 5, source: 'usb' },
});

const emptyResult: RecommendationResult = {
  bom: { lines: [] },
  netlist: { components: [], nets: [] },
  claims: [],
  coverage: [],
  unaccountedIo: [],
};

const state = (over: Partial<ContinuationState> = {}): ContinuationState => ({
  ...initialContinuationState(),
  ...over,
});

const withTurns = (...contents: string[]): ContinuationState =>
  state({ transcript: { turns: contents.map((content) => ({ role: 'user' as const, content })) } });

function session(over: Partial<ApiSessionDeps> = {}): ApiSessionDeps {
  return {
    nextTurn: async () => 'assistant reply',
    judge: async () => ({ done: false, sufficient: false }),
    extract: async () => requirements,
    recommend: async () => emptyResult,
    // the REAL preflight over the fixture catalog — deterministic, credential-free
    eligibility: (req) => assessGenerationEligibility(req, new FixtureComponentSearchProvider()),
    ...over,
  };
}

const deps = (over: Partial<ApiDeps> = {}): ApiDeps => ({
  model: 'claude-haiku-4-5-20251001',
  keyConfigured: true,
  session: session(),
  ...over,
});

const keyless: ApiDeps = { model: 'claude-haiku-4-5-20251001', keyConfigured: false };

// ---- capabilities ----------------------------------------------------------------------------------

describe('GET /api/capabilities', () => {
  it('declares the local-live runtime with free-form support and the model', () => {
    const result = handleCapabilities(deps());
    expect(result.status).toBe(200);
    expect(result.body).toEqual({
      mode: 'local-live',
      supportsFreeForm: true,
      keyConfigured: true,
      model: 'claude-haiku-4-5-20251001',
    });
  });

  it('answers keyConfigured:false WITHOUT a key — the server starts and reports the truth', () => {
    const result = handleCapabilities(keyless);
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ keyConfigured: false, mode: 'local-live' });
  });

  it('never carries a credential field of any kind', () => {
    const serialized = JSON.stringify(handleCapabilities(deps()).body);
    for (const token of ['apiKey', 'api_key', 'ANTHROPIC_API_KEY', 'sk-ant-', 'Authorization']) {
      expect(serialized).not.toContain(token);
    }
  });
});

// ---- no-key behaviour ------------------------------------------------------------------------------

describe('keyless server — LLM-backed endpoints', () => {
  it('answers no-api-key on turn, extract and generate without throwing', async () => {
    for (const result of [
      await handleTurn(keyless, { state: state() }),
      await handleExtract(keyless, { state: state() }),
      await handleGenerate(keyless, { requirements }),
    ]) {
      expect(result.body).toMatchObject({ ok: false, error: { code: 'no-api-key' } });
    }
  });

  it('buildApiDeps constructs NO provider client when the key is absent', () => {
    const built = buildApiDeps({ env: {} });
    expect(built.keyConfigured).toBe(false);
    expect(built.session).toBeUndefined();
  });

  it('buildApiDeps treats an empty-string key as absent rather than constructing a doomed client', () => {
    expect(buildApiDeps({ env: { ANTHROPIC_API_KEY: '' } }).keyConfigured).toBe(false);
  });

  it('buildApiDeps wires a session when a key IS present, and reports the model but never the key', () => {
    const built = buildApiDeps({ env: { ANTHROPIC_API_KEY: FAKE_KEY, ANTHROPIC_MODEL: 'claude-opus-4-8' } });
    expect(built.keyConfigured).toBe(true);
    expect(built.session).toBeDefined();
    expect(built.model).toBe('claude-opus-4-8');
    expect(JSON.stringify({ model: built.model, keyConfigured: built.keyConfigured })).not.toContain(FAKE_KEY);
  });
});

// ---- request validation / limits -------------------------------------------------------------------

describe('inbound validation and limits', () => {
  it('rejects a malformed request shape as bad-request without touching the session', async () => {
    const extract = vi.fn();
    const result = await handleTurn(deps({ session: session({ extract }) }), { nope: true });
    expect(result.body).toMatchObject({ ok: false, error: { code: 'bad-request' } });
    expect(extract).not.toHaveBeenCalled();
  });

  it('rejects an over-length transcript BEFORE any provider invocation', async () => {
    const nextTurn = vi.fn(async () => 'reply');
    const judge = vi.fn(async () => ({ done: false, sufficient: false }));
    const turns = Array.from({ length: MAX_TRANSCRIPT_TURNS + 1 }, () => ({
      role: 'user' as const,
      content: 'x',
    }));
    const result = await handleTurn(deps({ session: session({ nextTurn, judge }) }), {
      state: { ...state(), transcript: { turns } },
    });
    expect(result.body).toMatchObject({ ok: false, error: { code: 'too-many-turns' } });
    expect(nextTurn).not.toHaveBeenCalled();
    expect(judge).not.toHaveBeenCalled();
  });

  it('rejects an oversized single message BEFORE any provider invocation', async () => {
    const extract = vi.fn(async () => requirements);
    const result = await handleExtract(deps({ session: session({ extract }) }), {
      state: { ...state(), transcript: { turns: [{ role: 'user', content: 'x'.repeat(5000) }] } },
    });
    expect(result.body).toMatchObject({ ok: false, error: { code: 'too-large' } });
    expect(extract).not.toHaveBeenCalled();
  });

  it('rejects domain-invalid requirements at the generate boundary without recommending', async () => {
    const recommend = vi.fn(async () => emptyResult);
    const result = await handleGenerate(deps({ session: session({ recommend }) }), {
      requirements: { functions: ['not-a-real-tag'] },
    });
    expect(result.body).toMatchObject({ ok: false, error: { code: 'bad-request' } });
    expect(recommend).not.toHaveBeenCalled();
  });

  it('unknown routes answer the envelope, never a crash', async () => {
    const result = await route(deps(), 'POST', '/api/nope', {});
    expect(result.status).toBe(404);
    expect(result.body).toMatchObject({ ok: false, error: { code: 'bad-request' } });
  });
});

// ---- provider failure redaction --------------------------------------------------------------------

describe('provider failure redaction', () => {
  const LEAKY = new Error(
    `401 {"error":{"message":"invalid x-api-key ${FAKE_KEY}"}}\n    at Anthropic.request (/app/node_modules/@anthropic-ai/sdk/core.js:1:1)`,
  );

  it('a provider error becomes provider-unavailable with an AUTHORED message', async () => {
    const result = await handleTurn(
      deps({
        session: session({
          judge: async () => {
            throw LEAKY;
          },
        }),
      }),
      { state: withTurns('hello') },
    );
    expect(result.body).toMatchObject({ ok: false, error: { code: 'provider-unavailable' } });
  });

  it('no fragment of the provider payload, key, path or stack crosses the boundary', async () => {
    for (const failing of ['judge', 'nextTurn'] as const) {
      const result = await handleTurn(
        deps({
          session: session({
            [failing]: async () => {
              throw LEAKY;
            },
          }),
        }),
        { state: withTurns('hello') },
      );
      const serialized = JSON.stringify(result.body);
      for (const secret of [FAKE_KEY, 'sk-ant-', 'x-api-key', 'node_modules', '    at ', '401']) {
        expect(serialized).not.toContain(secret);
      }
    }
  });

  it('a recommendation failure is recommendation-failed and equally redacted', async () => {
    const result = await handleGenerate(
      deps({
        session: session({
          recommend: async () => {
            throw LEAKY;
          },
        }),
      }),
      { requirements },
    );
    expect(result.body).toMatchObject({ ok: false, error: { code: 'recommendation-failed' } });
    expect(JSON.stringify(result.body)).not.toContain(FAKE_KEY);
  });

  it('the REAL client\'s structural failures classify as model-output-invalid (no network, no key)', async () => {
    // Drive the actual AnthropicLlmClient with an injected SDK stub: no key is read, nothing is sent.
    const noToolUse = {
      messages: { create: async () => ({ content: [{ type: 'text', text: 'hi' }], usage: { input_tokens: 1, output_tokens: 1 } }) },
    } as unknown as Anthropic;
    const client = new AnthropicLlmClient({ client: noToolUse });
    await expect(client.extractStructured('p', 'Requirements')).rejects.toThrow();
    const thrown = await client.extractStructured('p', 'Requirements').catch((e: unknown) => e);
    expect(classifyProviderError(thrown)).toBe('model-output-invalid');

    const refusal = {
      messages: { create: async () => ({ content: [], stop_reason: 'refusal', usage: { input_tokens: 1, output_tokens: 1 } }) },
    } as unknown as Anthropic;
    const refused = await new AnthropicLlmClient({ client: refusal }).complete('p').catch((e: unknown) => e);
    expect(classifyProviderError(refused)).toBe('model-output-invalid');
  });

  it('anything else classifies as provider-unavailable', () => {
    expect(classifyProviderError(new Error('ECONNREFUSED'))).toBe('provider-unavailable');
    expect(classifyProviderError('a string')).toBe('provider-unavailable');
  });
});

// ---- turn: continuity, prompt-back, and NO implicit generation --------------------------------------

describe('POST /api/turn', () => {
  it('returns exactly one reply and the state that carries it forward', async () => {
    const result = await handleTurn(deps(), { state: withTurns('I want a bike tracker') });
    expect(result.status).toBe(200);
    const body = result.body as { ok: true; reply: string; state: ContinuationState };
    expect(body.reply).toBe('assistant reply');
    expect(body.state.transcript.turns).toEqual([
      { role: 'user', content: 'I want a bike tracker' },
      { role: 'assistant', content: 'assistant reply' },
    ]);
  });

  it('multi-turn continuity works purely from browser-carried state (no server session)', async () => {
    let turn = 0;
    const live = deps({ session: session({ nextTurn: async () => `reply ${++turn}` }) });
    const first = (await handleTurn(live, { state: withTurns('one') })).body as { state: ContinuationState };
    const second = (await handleTurn(live, {
      state: { ...first.state, transcript: { turns: [...first.state.transcript.turns, { role: 'user', content: 'two' }] } },
    })).body as { state: ContinuationState };
    expect(second.state.transcript.turns.map((t) => t.content)).toEqual([
      'one',
      'reply 1',
      'two',
      'reply 2',
    ]);
  });

  it('threads the #39 prompt-back context into the interviewer and records it in the state', async () => {
    const nextTurn = vi.fn(async () => 'one more question');
    const result = await handleTurn(
      deps({
        session: session({
          nextTurn,
          judge: async () => ({ done: true, sufficient: false, missing: 'the supply voltage' }),
        }),
      }),
      { state: withTurns('that is everything') },
    );
    expect(nextTurn).toHaveBeenCalledWith(expect.anything(), 'the supply voltage', undefined, expect.anything());
    const body = result.body as { state: ContinuationState };
    expect(body.state.promptedBack).toBe(true);
    expect(body.state.missing).toBe('the supply voltage');
  });

  it('threads the #49 grounded failure note exactly ONCE, then clears it', async () => {
    const nextTurn = vi.fn(async () => 'about those parts…');
    const carried = state({
      transcript: { turns: [{ role: 'user', content: 'ok' }] },
      invalidTags: ['reed-switch'],
      extractionFailed: true,
    });
    const result = await handleTurn(deps({ session: session({ nextTurn }) }), { state: carried });
    expect(nextTurn).toHaveBeenCalledWith(expect.anything(), undefined, ['reed-switch'], expect.anything());
    const body = result.body as { state: ContinuationState };
    expect(body.state.extractionFailed).toBe(false);
    expect(body.state.invalidTags).toEqual(['reed-switch']);
  });

  it('a judged-complete conversation still only returns a reply — it NEVER generates', async () => {
    const recommend = vi.fn(async () => emptyResult);
    const extract = vi.fn(async () => requirements);
    const result = await handleTurn(
      deps({
        session: session({ recommend, extract, judge: async () => ({ done: true, sufficient: true }) }),
      }),
      { state: withTurns('generate it') },
    );
    expect(result.body).toMatchObject({ ok: true });
    expect(recommend).not.toHaveBeenCalled();
    expect(extract).not.toHaveBeenCalled();
    expect(JSON.stringify(result.body)).not.toContain('design');
  });
});

// ---- extract: canonical model + the recoverable path -----------------------------------------------

describe('POST /api/extract', () => {
  it('returns validated Requirements AND the SERVER-composed review model', async () => {
    const result = await handleExtract(deps(), { state: withTurns('I need one button') });
    const body = result.body as { ok: true; requirements: unknown; review: { functions: unknown[]; yourWords: string[] } };
    expect(body.ok).toBe(true);
    expect(body.requirements).toEqual(requirements);
    expect(body.review.functions).toEqual([{ tag: 'button', label: 'button', count: undefined }]);
    // Provenance: yourWords is VERBATIM user input only — composed server-side, never by a screen.
    expect(body.review.yourWords).toEqual(['I need one button']);
  });

  it('never returns a design — extraction completion cannot generate', async () => {
    const recommend = vi.fn(async () => emptyResult);
    const result = await handleExtract(deps({ session: session({ recommend }) }), { state: withTurns('x') });
    expect(recommend).not.toHaveBeenCalled();
    expect(result.body).not.toHaveProperty('design');
  });

  it('a recoverable failure carries the code, the rejected values, honest wording and the state', async () => {
    const result = await handleExtract(
      deps({
        session: session({
          extract: async () => {
            throw new ExtractionValidationError(['/functions/0 must be equal to one of the allowed values'], [
              'reed-switch',
            ]);
          },
        }),
      }),
      { state: withTurns('I need a reed switch') },
    );
    expect(result.body).toMatchObject({ ok: false, error: { code: 'extraction-invalid' } });
    const body = result.body as {
      error: { message: string };
      invalidTags?: string[];
      state?: ContinuationState;
    };
    expect(body.invalidTags).toEqual(['reed-switch']);
    // The novice-readable wording is the SHARED recovery message, not a re-typed variant.
    expect(body.error.message).toContain('"reed-switch"');
    expect(body.error.message).toContain('design notes');
    expect(body.error.message).not.toMatch(/Error|stack|ajv|schema/i);
    // The conversation is carried forward, and the next attempt is pre-seeded.
    expect(body.state?.transcript.turns).toHaveLength(1);
    expect(body.state?.invalidTags).toEqual(['reed-switch']);
    expect(body.state?.extractionFailed).toBe(true);
  });

  it('accumulates rejected values across attempts and escalates the wording on a repeat', async () => {
    const throwing = session({
      extract: async () => {
        throw new ExtractionValidationError(['e'], ['soil-moisture']);
      },
    });
    const result = await handleExtract(deps({ session: throwing }), {
      state: state({
        transcript: { turns: [{ role: 'user', content: 'x' }] },
        invalidTags: ['reed-switch'],
        extractionFailed: true,
      }),
    });
    const body = result.body as { error: { message: string }; invalidTags?: string[] };
    expect(body.invalidTags).toEqual(['reed-switch', 'soil-moisture']);
    expect(body.error.message).toContain('I still couldn\'t represent');
  });

  it('pre-seeds the extraction with the carried recovery values', async () => {
    const extract = vi.fn(async () => requirements);
    await handleExtract(deps({ session: session({ extract }) }), {
      state: state({
        transcript: { turns: [{ role: 'user', content: 'x' }] },
        invalidTags: ['reed-switch'],
      }),
    });
    expect(extract).toHaveBeenCalledWith(expect.anything(), ['reed-switch'], undefined);
  });
});

// ---- generate: explicit only, canonical model ------------------------------------------------------

describe('POST /api/generate', () => {
  it('returns the SERVER-composed canonical design presentation model', async () => {
    const result = await handleGenerate(deps(), { requirements });
    const body = result.body as { ok: true; design: { status: { label: string }; headings: Record<string, string> } };
    expect(body.ok).toBe(true);
    expect(body.design.status.label).toBe('Ready for review');
    // The honesty headings arrive composed — the browser is never handed a raw RecommendationResult.
    expect(Object.keys(body.design.headings)).toContain('withheldPower');
    expect(result.body).not.toHaveProperty('bom');
    expect(result.body).not.toHaveProperty('netlist');
  });

  it('REFUSES to generate over a contradicted interpretation — the gate is not browser-only', async () => {
    const recommend = vi.fn(async () => emptyResult);
    const result = await handleGenerate(deps({ session: session({ recommend }) }), {
      requirements,
      state: state({ interpretation: 'contradicted' }),
    });
    expect(result.body).toMatchObject({ ok: false, error: { code: 'bad-request' } });
    expect((result.body as { error: { message: string } }).error.message).toMatch(/contradicted/i);
    expect(recommend).not.toHaveBeenCalled();
  });

  it('REFUSES to generate over blocking unresolved power/controller information (typed generation-blocked)', async () => {
    const recommend = vi.fn(async () => emptyResult);
    const unresolved = applyRequirementsDefaults({
      functions: ['button'],
      supply: { railVolts: 5, source: 'unspecified' },
    });
    const result = await handleGenerate(deps({ session: session({ recommend }) }), {
      requirements: unresolved,
    });
    expect(result.body).toMatchObject({ ok: false, error: { code: 'generation-blocked' } });
    expect((result.body as { error: { message: string } }).error.message).toMatch(/power source not specified/);
    expect(recommend).not.toHaveBeenCalled();
  });

  it('applies the SAME session-seam honesty enrichment the CLI applies (#56 unrepresentable)', async () => {
    const result = await handleGenerate(deps(), {
      requirements,
      state: state({ invalidTags: ['reed-switch'] }),
    });
    const body = result.body as { design: { unrepresentable: string[] } };
    expect(body.design.unrepresentable).toEqual(['reed-switch']);
  });
});

// ---- outbound validation ---------------------------------------------------------------------------

describe('outbound response validation', () => {
  it('a success body that fails its own contract is replaced by server-unavailable', () => {
    const broken = checkOutbound('/api/turn', { status: 200, body: { ok: true } as never });
    expect(broken.status).toBe(503);
    expect(broken.body).toMatchObject({ ok: false, error: { code: 'server-unavailable' } });
  });

  it('a valid success body passes through untouched', async () => {
    const result = await route(deps(), 'GET', '/api/capabilities', undefined);
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ mode: 'local-live' });
  });
});
