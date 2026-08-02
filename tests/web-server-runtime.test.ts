// The server-backed web runtime (local-live) over an INJECTED fetch — no sockets, no network, no key.
// This is the browser's half of the bridge: it must speak the shared contract, surface every failure
// honestly with a vocabulary code, keep the carried state intact, and never fall back to the demo.

import { describe, it, expect, vi } from 'vitest';
import {
  buildServerWebAppDependencies,
  loadServerCapabilities,
} from '../src/web/server/server-runtime';
import { ApiClient, type FetchLike } from '../src/web/server/api-client';
import { RuntimeFailure } from '../src/web/runtime-failure';
import { buildDemoWebAppDependencies } from '../src/web/demo/demo-runtime';
import {
  API_PATHS,
  MAX_BODY_BYTES,
  initialContinuationState,
  type ContinuationState,
} from '../src/api/contract';
import { applyRequirementsDefaults } from '../src/shared/models';
import { requirementsReviewModel, designPresentationModel } from '../src/presentation/presentation-model';

const requirements = applyRequirementsDefaults({ functions: ['button'] });
const review = requirementsReviewModel(requirements, { yourWords: ['I need a button'] });
const design = designPresentationModel({
  bom: { lines: [] },
  netlist: { components: [], nets: [] },
  claims: [],
  coverage: [],
  unaccountedIo: [],
});

const state = (over: Partial<ContinuationState> = {}): ContinuationState => ({
  ...initialContinuationState(),
  ...over,
});

/** A fetch stub over a fixed route table. Records every call so requests can be asserted. */
function stubFetch(
  routes: Record<string, { status?: number; body: unknown }>,
): { fetchFn: FetchLike; calls: { path: string; init?: RequestInit }[] } {
  const calls: { path: string; init?: RequestInit }[] = [];
  const fetchFn: FetchLike = async (path, init) => {
    calls.push({ path, init });
    const route = routes[path];
    if (route === undefined) throw new TypeError('Failed to fetch');
    return {
      ok: (route.status ?? 200) < 400,
      status: route.status ?? 200,
      json: async () => route.body,
    } as Response;
  };
  return { fetchFn, calls };
}

const deps = (routes: Record<string, { status?: number; body: unknown }>, keyConfigured = true) =>
  buildServerWebAppDependencies({
    fetchFn: stubFetch(routes).fetchFn,
    keyConfigured,
    model: 'claude-haiku-4-5-20251001',
  });

describe('capabilities bootstrap', () => {
  it('reports the server truth: mode, key state and model', async () => {
    const { fetchFn } = stubFetch({
      [API_PATHS.capabilities]: {
        body: { mode: 'local-live', supportsFreeForm: true, keyConfigured: false, model: 'claude-haiku-4-5-20251001' },
      },
    });
    const caps = await loadServerCapabilities(fetchFn);
    expect(caps).toEqual({ ok: true, keyConfigured: false, model: 'claude-haiku-4-5-20251001' });
  });

  it('an unreachable server yields an HONEST failure, never a silent demo substitution', async () => {
    const { fetchFn } = stubFetch({});
    const caps = await loadServerCapabilities(fetchFn);
    expect(caps.ok).toBe(false);
    expect(caps.ok === false && caps.code).toBe('server-unavailable');
    expect(caps.ok === false && caps.message).toMatch(/not responding/i);
    // Nothing about the demonstration is reachable from this path.
    expect(JSON.stringify(caps)).not.toMatch(/demo|demonstration/i);
  });

  it('a capabilities response that fails the contract is a failure, not a guess', async () => {
    const { fetchFn } = stubFetch({
      [API_PATHS.capabilities]: { body: { mode: 'offline-demo', supportsFreeForm: true, keyConfigured: true, model: 'm' } },
    });
    expect((await loadServerCapabilities(fetchFn)).ok).toBe(false);
  });

  it('the live runtime declares local-live with free-form support and the fetched key state', () => {
    const caps = deps({}, false).capabilities;
    expect(caps.mode).toBe('local-live');
    expect(caps.supportsFreeForm).toBe(true);
    expect(caps.keyConfigured).toBe(false);
    expect(caps.model).toBe('claude-haiku-4-5-20251001');
  });
});

describe('turn / extract / generate over injected fetch', () => {
  it('carries the browser state to the server and returns the reply plus the next state', async () => {
    const next = state({ transcript: { turns: [{ role: 'assistant', content: 'hi' }] } });
    const { fetchFn, calls } = stubFetch({ [API_PATHS.turn]: { body: { ok: true, reply: 'hi', state: next } } });
    const runtime = buildServerWebAppDependencies({ fetchFn, keyConfigured: true, model: 'm' });
    const carried = state({ transcript: { turns: [{ role: 'user', content: 'hello' }] } });

    const result = await runtime.nextAssistantReply(carried);
    expect(result.reply).toBe('hi');
    expect(result.state).toEqual(next);
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ state: carried });
  });

  it('returns the SERVER-composed review model — the browser derives nothing', async () => {
    const runtime = deps({
      [API_PATHS.extract]: { body: { ok: true, requirements, review, state: state() } },
    });
    const result = await runtime.extractRequirements(state());
    expect(result.review).toEqual(review);
    expect(result.requirements).toEqual(requirements);
  });

  it('returns the SERVER-composed design model', async () => {
    const runtime = deps({ [API_PATHS.generate]: { body: { ok: true, design } } });
    expect(await runtime.generate(requirements, state())).toEqual(design);
  });

  it('sends requirements AND the carried recovery values to the generate endpoint', async () => {
    const { fetchFn, calls } = stubFetch({ [API_PATHS.generate]: { body: { ok: true, design } } });
    const runtime = buildServerWebAppDependencies({ fetchFn, keyConfigured: true, model: 'm' });
    const carried = state({ invalidTags: ['reed-switch'] });
    await runtime.generate(requirements, carried);
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ requirements, state: carried });
  });

  it('never sends a credential header or field of any kind', async () => {
    const { fetchFn, calls } = stubFetch({ [API_PATHS.turn]: { body: { ok: true, reply: 'x', state: state() } } });
    await buildServerWebAppDependencies({ fetchFn, keyConfigured: true, model: 'm' }).nextAssistantReply(state());
    const serialized = JSON.stringify(calls[0]);
    for (const token of ['Authorization', 'authorization', 'x-api-key', 'apiKey', 'sk-ant-', 'ANTHROPIC']) {
      expect(serialized).not.toContain(token);
    }
  });
});

describe('honest failure surfacing', () => {
  it('an unreachable server produces server-unavailable, not a fabricated reply', async () => {
    const runtime = deps({});
    await expect(runtime.nextAssistantReply(state())).rejects.toBeInstanceOf(RuntimeFailure);
    const failure = await runtime.nextAssistantReply(state()).catch((e: unknown) => e as RuntimeFailure) as unknown as RuntimeFailure;
    expect(failure.code).toBe('server-unavailable');
  });

  it('a server error envelope is surfaced with the SERVER\'s code and message', async () => {
    const runtime = deps({
      [API_PATHS.turn]: { status: 503, body: { ok: false, error: { code: 'no-api-key', message: 'no key here' } } },
    });
    const failure = await runtime.nextAssistantReply(state()).catch((e: unknown) => e as RuntimeFailure) as unknown as RuntimeFailure;
    expect(failure.code).toBe('no-api-key');
    expect(failure.message).toBe('no key here');
  });

  it('a recoverable extraction failure carries the values AND the continuation state forward', async () => {
    const recovered = state({ invalidTags: ['reed-switch'], extractionFailed: true });
    const runtime = deps({
      [API_PATHS.extract]: {
        status: 422,
        body: {
          ok: false,
          error: { code: 'extraction-invalid', message: 'could not represent "reed-switch"' },
          invalidTags: ['reed-switch'],
          state: recovered,
        },
      },
    });
    const failure = await runtime.extractRequirements(state()).catch((e: unknown) => e as RuntimeFailure) as unknown as RuntimeFailure;
    expect(failure.code).toBe('extraction-invalid');
    expect(failure.invalidTags).toEqual(['reed-switch']);
    expect(failure.state).toEqual(recovered);
  });

  it('a malformed success body is a failure — never treated as a successful extraction', async () => {
    const runtime = deps({ [API_PATHS.extract]: { body: { ok: true, requirements: {}, review: 'nope', state: state() } } });
    const failure = await runtime.extractRequirements(state()).catch((e: unknown) => e as RuntimeFailure) as unknown as RuntimeFailure;
    expect(failure).toBeInstanceOf(RuntimeFailure);
    expect(failure.code).toBe('server-unavailable');
  });

  it('an unparseable error body still yields a vocabulary code, never a raw payload', async () => {
    const fetchFn: FetchLike = async () =>
      ({ ok: false, status: 500, json: async () => { throw new Error('not json'); } }) as unknown as Response;
    const failure = await new ApiClient({ fetchFn })
      .turn(state())
      .catch((e: unknown) => e as RuntimeFailure) as unknown as RuntimeFailure;
    expect(failure.code).toBe('server-unavailable');
    expect(failure.message).not.toContain('not json');
  });

  it('refuses an oversized request locally, before it reaches the wire', async () => {
    const fetchFn = vi.fn<FetchLike>();
    const huge = state({
      transcript: { turns: [{ role: 'user', content: 'x'.repeat(MAX_BODY_BYTES + 1) }] },
    });
    const failure = await new ApiClient({ fetchFn }).turn(huge).catch((e: unknown) => e as RuntimeFailure) as unknown as RuntimeFailure;
    expect(failure.code).toBe('too-large');
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe('both runtimes conform to the same boundary', () => {
  it('the demo and the server runtime expose identical seams', () => {
    const demo = buildDemoWebAppDependencies();
    const server = deps({});
    for (const key of ['capabilities', 'nextAssistantReply', 'extractRequirements', 'generate'] as const) {
      expect(typeof demo[key]).toBe(typeof server[key]);
    }
    expect(demo.capabilities.mode).toBe('offline-demo');
    expect(server.capabilities.mode).toBe('local-live');
  });

  it('the demo declares NO free-form support and the live runtime declares it — never conflated', () => {
    expect(buildDemoWebAppDependencies().capabilities.supportsFreeForm).toBe(false);
    expect(deps({}).capabilities.supportsFreeForm).toBe(true);
  });

  it('the demo composes the same canonical models the server composes', async () => {
    const demo = buildDemoWebAppDependencies();
    const model = await demo.generate(requirements, initialContinuationState());
    expect(Object.keys(model).sort()).toEqual(Object.keys(design).sort());
  });
});
