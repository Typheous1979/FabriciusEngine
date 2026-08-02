// The SHARED API contract (Phase 1 local runtime bridge) — the schema/limits/vocabulary layer that both
// the browser client and the server handlers consume. These tests are the proof that there is exactly
// ONE definition: they assert the shape rules, the three shared limits, the closed error vocabulary, and
// the invariant error envelope. Deterministic, offline, credential-free.

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  API_ERROR_CODES,
  API_HOST,
  API_PATHS,
  API_PORT,
  MAX_BODY_BYTES,
  MAX_MESSAGE_BYTES,
  MAX_TRANSCRIPT_TURNS,
  SAFE_MESSAGES,
  errorEnvelope,
  initialContinuationState,
  isApiErrorCode,
  validateContinuationState,
  validateGenerateRequest,
  validateTurnRequest,
  validateCapabilitiesResponse,
  validateErrorEnvelope,
  type ContinuationState,
} from '../src/api/contract';

const state = (over: Partial<ContinuationState> = {}): ContinuationState => ({
  ...initialContinuationState(),
  ...over,
});

describe('transport constants', () => {
  it('binds the API to loopback on the fixed port 5177', () => {
    expect(API_HOST).toBe('127.0.0.1');
    expect(API_PORT).toBe(5177);
  });

  it('exposes the four endpoints under /api', () => {
    expect(API_PATHS).toEqual({
      capabilities: '/api/capabilities',
      turn: '/api/turn',
      extract: '/api/extract',
      generate: '/api/generate',
    });
  });
});

describe('shared limits', () => {
  it('pins the three limits as shared constants', () => {
    expect(MAX_BODY_BYTES).toBe(64 * 1024);
    expect(MAX_TRANSCRIPT_TURNS).toBe(40);
    expect(MAX_MESSAGE_BYTES).toBe(4 * 1024);
  });

  it('rejects a transcript over the turn cap with too-many-turns', () => {
    const turns = Array.from({ length: MAX_TRANSCRIPT_TURNS + 1 }, (_, i) => ({
      role: i % 2 === 0 ? ('user' as const) : ('assistant' as const),
      content: 'x',
    }));
    const result = validateContinuationState({ ...state(), transcript: { turns } });
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.code).toBe('too-many-turns');
  });

  it('accepts a transcript exactly at the turn cap', () => {
    const turns = Array.from({ length: MAX_TRANSCRIPT_TURNS }, () => ({
      role: 'user' as const,
      content: 'x',
    }));
    expect(validateContinuationState({ ...state(), transcript: { turns } }).ok).toBe(true);
  });

  it('rejects a single oversized message with too-large — measured in BYTES, not characters', () => {
    // Multi-byte characters must count as their encoded size, or the cap is bypassable.
    const content = 'é'.repeat(MAX_MESSAGE_BYTES / 2 + 1); // 2 bytes each
    const result = validateContinuationState({
      ...state(),
      transcript: { turns: [{ role: 'user', content }] },
    });
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.code).toBe('too-large');
  });
});

describe('error vocabulary and envelope', () => {
  it('supports exactly the ten required codes (the nine originals + generation-blocked)', () => {
    expect([...API_ERROR_CODES].sort()).toEqual(
      [
        'bad-request',
        'extraction-invalid',
        'generation-blocked',
        'model-output-invalid',
        'no-api-key',
        'provider-unavailable',
        'recommendation-failed',
        'server-unavailable',
        'too-large',
        'too-many-turns',
      ].sort(),
    );
  });

  it('rejects codes outside the closed vocabulary', () => {
    expect(isApiErrorCode('no-api-key')).toBe(true);
    expect(isApiErrorCode('teapot')).toBe(false);
  });

  it('uses ONE envelope shape: {ok:false, error:{code, message}}', () => {
    const envelope = errorEnvelope('bad-request', 'nope');
    expect(envelope).toEqual({ ok: false, error: { code: 'bad-request', message: 'nope' } });
  });

  it('carries recoverable extraction detail as optional siblings, never a second envelope shape', () => {
    const envelope = errorEnvelope('extraction-invalid', 'msg', {
      invalidTags: ['reed-switch'],
      state: state(),
    });
    expect(envelope.ok).toBe(false);
    expect(envelope.error.code).toBe('extraction-invalid');
    expect(envelope.invalidTags).toEqual(['reed-switch']);
    expect(envelope.state).toBeDefined();
  });

  it('has an authored safe message for every code', () => {
    for (const code of API_ERROR_CODES) {
      expect(typeof SAFE_MESSAGES[code]).toBe('string');
      expect(SAFE_MESSAGES[code].length).toBeGreaterThan(10);
    }
  });

  it('validates an inbound error envelope and refuses an unrecognised code', () => {
    expect(validateErrorEnvelope({ ok: false, error: { code: 'bad-request', message: 'x' } }).ok).toBe(true);
    expect(validateErrorEnvelope({ ok: false, error: { code: 'nope', message: 'x' } }).ok).toBe(false);
    expect(validateErrorEnvelope({ ok: true }).ok).toBe(false);
  });
});

describe('request validation', () => {
  it('rejects a non-object body as bad-request', () => {
    for (const body of [null, 'string', 42, []]) {
      const result = validateTurnRequest(body);
      expect(result.ok).toBe(false);
      expect(result.ok === false && result.code).toBe('bad-request');
    }
  });

  it('rejects continuation state with a wrong-shaped turn', () => {
    const result = validateContinuationState({
      ...state(),
      transcript: { turns: [{ role: 'system', content: 'x' }] },
    });
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.code).toBe('bad-request');
  });

  it('rejects continuation state missing its recovery/interpretation fields', () => {
    expect(validateContinuationState({ transcript: { turns: [] } }).ok).toBe(false);
    expect(validateContinuationState({ ...state(), invalidTags: 'nope' }).ok).toBe(false);
    expect(validateContinuationState({ ...state(), interpretation: 'maybe' }).ok).toBe(false);
  });

  it('round-trips a valid continuation state, carrying recovery + interpretation context', () => {
    const carried = state({
      transcript: { turns: [{ role: 'user', content: 'hi' }] },
      invalidTags: ['reed-switch'],
      missing: 'the supply voltage',
      extractionFailed: true,
      promptedBack: true,
      interpretation: 'contradicted',
    });
    const result = validateContinuationState(carried);
    expect(result.ok).toBe(true);
    expect(result.ok === true && result.value).toEqual(carried);
  });

  it('requires requirements on a generate request but never restates the Requirements schema', () => {
    expect(validateGenerateRequest({}).ok).toBe(false);
    expect(validateGenerateRequest({ requirements: { anything: true } }).ok).toBe(true);
    const contract = readFileSync(
      fileURLToPath(new URL('../src/api/contract.ts', import.meta.url)),
      'utf8',
    );
    expect(contract).not.toContain('requirementsSchema');
    expect(contract).not.toContain('FUNCTION_TAGS');
  });
});

describe('response validation', () => {
  it('accepts the exact capabilities shape and refuses a mislabelled runtime', () => {
    expect(
      validateCapabilitiesResponse({
        mode: 'local-live',
        supportsFreeForm: true,
        keyConfigured: false,
        model: 'claude-haiku-4-5-20251001',
      }).ok,
    ).toBe(true);
    expect(
      validateCapabilitiesResponse({ mode: 'offline-demo', supportsFreeForm: true, keyConfigured: true, model: 'm' })
        .ok,
    ).toBe(false);
  });
});

describe('single-source discipline', () => {
  const srcDir = fileURLToPath(new URL('../src/', import.meta.url));

  function sources(dir: string): string[] {
    const out: string[] = [];
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) out.push(...sources(full));
      else if (/\.tsx?$/.test(entry)) out.push(full);
    }
    return out;
  }

  it('the limits and the error vocabulary are declared in the contract and nowhere else', () => {
    const offenders: string[] = [];
    for (const file of sources(srcDir)) {
      if (file.endsWith(join('api', 'contract.ts'))) continue;
      const text = readFileSync(file, 'utf8');
      if (/MAX_BODY_BYTES\s*=/.test(text) || /MAX_TRANSCRIPT_TURNS\s*=/.test(text) || /MAX_MESSAGE_BYTES\s*=/.test(text)) {
        offenders.push(`${file} redeclares a shared limit`);
      }
      if (/API_ERROR_CODES\s*=/.test(text)) {
        offenders.push(`${file} redeclares the error vocabulary`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('the contract imports no server, provider, CLI or IO module', () => {
    const contract = readFileSync(fileURLToPath(new URL('../src/api/contract.ts', import.meta.url)), 'utf8');
    const specifiers = [...contract.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
    const offenders = specifiers.filter((s) =>
      /^node:|@anthropic-ai|\/cli\/|anthropic-llm-client|^react/.test(s),
    );
    expect(offenders).toEqual([]);
    // Types only: the contract must not pull a runtime implementation into the browser bundle either.
    expect(contract).not.toMatch(/^import (?!type )/m);
  });
});
