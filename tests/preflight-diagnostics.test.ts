// LOCAL DIAGNOSTIC CAPTURE + sanitized replay (#94 slice 1), red-first.
//
// G. disabled by default: not a single file is written and runtime behavior is untouched.
// H. enabled: schema-valid manifest/events/replay, deterministic content, and NOTHING sensitive —
//    provider keys, authorization headers, environment values, raw transcripts and user prose are
//    structurally impossible to emit (sanitizer) or fail the write closed (secret guard).
// The replay artifact reproduces blocker codes, ownership and the handoff decision with no LLM.

import { mkdtempSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  DiagnosticsRecorder,
  DIAGNOSTICS_SCHEMA_VERSION,
  DIAGNOSTICS_ENV_VAR,
  buildReplayArtifact,
  containsSecretShapedText,
  diagnosticsEnabled,
  sanitizeDiagnosticPayload,
  type DiagnosticEvent,
} from '../src/application/diagnostics';
import { assessPreflight } from '../src/application/preflight';
import { replayPreflight, isReplayArtifact } from '../src/application/preflight-replay';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { applyRequirementsDefaults, type Requirements } from '../src/shared/models';

const provider = new FixtureComponentSearchProvider();
const tempDir = (): string => mkdtempSync(join(tmpdir(), 'fab-diag-'));

const BLOCKED = (): Requirements =>
  applyRequirementsDefaults({
    projectType: 'other',
    mcu: { family: 'esp32' },
    supply: {
      railVolts: 0,
      source: 'battery',
      sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.2 },
      directInput: { inputPath: 'VDD', converterRefused: true },
    },
    io: { digitalIn: 1, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 },
    functions: ['button'],
    constraints: [{ kind: 'battery-powered', value: true }],
    notes: 'the person typed a lot of prose here that must never be recorded',
  });

const recorder = (dir: string, enabled: boolean): DiagnosticsRecorder =>
  new DiagnosticsRecorder({
    enabled,
    dir,
    runId: 'run-fixed',
    engineVersion: 'test-engine',
    catalogFingerprint: 'catalog-abc',
  });

// ---- G. disabled ------------------------------------------------------------------------------------

describe('G. diagnostics disabled — nothing is written', () => {
  it('the env switch is off unless exactly "1"', () => {
    expect(diagnosticsEnabled({})).toBe(false);
    expect(diagnosticsEnabled({ [DIAGNOSTICS_ENV_VAR]: '0' })).toBe(false);
    expect(diagnosticsEnabled({ [DIAGNOSTICS_ENV_VAR]: 'true' })).toBe(false);
    expect(diagnosticsEnabled({ [DIAGNOSTICS_ENV_VAR]: '1' })).toBe(true);
  });

  it('records and replays are no-ops, and no directory appears', () => {
    const dir = tempDir();
    const rec = recorder(dir, false);
    expect(rec.enabled).toBe(false);
    expect(
      rec.record({ type: 'conversation-preflight', blockers: [], outcome: 'ready', turnCount: 1, repeatedQuestionCount: 0 }),
    ).toBeUndefined();
    expect(rec.writeReplay({} as never)).toBe(false);
    expect(readdirSync(dir)).toEqual([]);
  });
});

// ---- H. enabled -------------------------------------------------------------------------------------

describe('H. diagnostics enabled — schema-valid, sanitized artifacts', () => {
  it('writes a versioned manifest and an events line per record', () => {
    const dir = tempDir();
    const rec = recorder(dir, true);
    rec.record({
      type: 'conversation-preflight',
      blockers: [],
      outcome: 'ready',
      turnCount: 3,
      repeatedQuestionCount: 0,
      timestamp: '2026-01-01T00:00:00.000Z',
    });
    rec.record({
      type: 'blocker-routed',
      blockers: [
        {
          code: 'board-identity-unknown',
          ownership: 'conversation-resolvable',
          subject: 'VDD direct input',
          fingerprint: 'bf_deadbeef',
          remediationCategory: 'supply-missing-fact',
          disposition: 'raised',
        },
      ],
      outcome: 'conversation-action-required',
      turnCount: 4,
      repeatedQuestionCount: 0,
      timestamp: '2026-01-01T00:00:01.000Z',
    });

    const manifest = JSON.parse(readFileSync(join(rec.directory, 'manifest.json'), 'utf8')) as {
      schemaVersion: number;
      runId: string;
      catalogFingerprint: string;
    };
    expect(manifest.schemaVersion).toBe(DIAGNOSTICS_SCHEMA_VERSION);
    expect(manifest.runId).toBe('run-fixed');
    expect(manifest.catalogFingerprint).toBe('catalog-abc');

    const lines = readFileSync(join(rec.directory, 'events.jsonl'), 'utf8').trim().split('\n');
    expect(lines).toHaveLength(2);
    const events = lines.map((l) => JSON.parse(l) as DiagnosticEvent);
    // deterministic ordering + monotonic sequence
    expect(events.map((e) => e.seq)).toEqual([1, 2]);
    expect(events.map((e) => e.type)).toEqual(['conversation-preflight', 'blocker-routed']);
    expect(events[1].blockers[0].fingerprint).toBe('bf_deadbeef');
    expect(events[0].engineVersion).toBe('test-engine');
  });

  it('the sanitizer structurally removes transcripts, keys, headers, env and user prose', () => {
    const cleaned = sanitizeDiagnosticPayload({
      keep: 'yes',
      transcript: { turns: [{ role: 'user', content: 'secret prose' }] },
      turns: ['a'],
      apiKey: 'sk-ant-xxxxxxxxxxxx',
      authorization: 'Bearer abcdefghijkl',
      headers: { cookie: 'x' },
      env: { ANTHROPIC_API_KEY: 'x' },
      stack: 'Error: at /home/user',
      localStorage: { a: 1 },
      requirements: { notes: 'free prose', mcu: { family: 'esp32' } },
    }) as Record<string, unknown>;
    expect(cleaned.keep).toBe('yes');
    for (const forbidden of ['transcript', 'turns', 'apiKey', 'authorization', 'headers', 'env', 'stack', 'localStorage']) {
      expect(cleaned).not.toHaveProperty(forbidden);
    }
    // nested user prose is stripped too, while the normalized shape survives
    expect(cleaned.requirements).toEqual({ mcu: { family: 'esp32' } });
  });

  it('an event carrying a normalized Requirements never leaks its notes prose', () => {
    const dir = tempDir();
    const rec = recorder(dir, true);
    rec.record({
      type: 'requirements-review',
      requirements: BLOCKED(),
      blockers: [],
      outcome: 'blocked',
      turnCount: 2,
      repeatedQuestionCount: 0,
    });
    const body = readFileSync(join(rec.directory, 'events.jsonl'), 'utf8');
    expect(body).not.toContain('must never be recorded');
    expect(body).toContain('"family":"esp32"'); // the normalized shape IS kept
  });

  it('the secret guard fails CLOSED: a secret-shaped payload is dropped, not redacted-and-written', () => {
    const dir = tempDir();
    const rec = recorder(dir, true);
    const written = rec.record({
      type: 'runtime-failure',
      blockers: [],
      outcome: 'sk-ant-abcdefghijklmnop',
      turnCount: 1,
      repeatedQuestionCount: 0,
    });
    expect(written).toBeUndefined();
    expect(rec.lastWarning).toMatch(/secret-shaped/);
    expect(existsSync(join(rec.directory, 'events.jsonl'))).toBe(false);
  });

  it('the secret-pattern detector covers the shapes that matter', () => {
    for (const bad of [
      'sk-ant-abcdefghijklmnop',
      'Authorization: Bearer abcdefghijkl',
      'x-api-key: 12345678',
      'ANTHROPIC_API_KEY',
      '-----BEGIN RSA PRIVATE KEY-----',
    ]) {
      expect(containsSecretShapedText(bad), bad).toBe(true);
    }
    for (const ok of ['board-identity-unknown', 'the exact board is not known', 'VDD accepts at most 3.6V']) {
      expect(containsSecretShapedText(ok), ok).toBe(false);
    }
  });

  it('a write failure warns locally and never reports success', () => {
    // a FILE used as a directory: mkdir fails immediately and deterministically (ENOTDIR)
    const base = tempDir();
    const asFile = join(base, 'not-a-dir');
    writeFileSync(asFile, 'x');
    const rec = recorder(asFile, true);
    const out = rec.record({
      type: 'conversation-preflight',
      blockers: [],
      outcome: 'ready',
      turnCount: 1,
      repeatedQuestionCount: 0,
    });
    expect(out).toBeUndefined();
    expect(rec.lastWarning).toMatch(/write failed/);
  });
});

// ---- replay -----------------------------------------------------------------------------------------

describe('sanitized replay artifact reproduces the blocker without an LLM', () => {
  it('round-trips: write, re-read, and re-derive the same verdict deterministically', async () => {
    const req = BLOCKED();
    const pre = await assessPreflight(req, provider);
    const artifact = buildReplayArtifact({
      runId: 'run-fixed',
      engineVersion: 'test-engine',
      catalogFingerprint: 'catalog-abc',
      requirements: req,
      decisions: [],
      status: pre.status,
      blockers: pre.blockers,
      mayOfferReview: pre.mayOfferReview,
      generationEligible: pre.generationEligible,
    });

    const dir = tempDir();
    const rec = recorder(dir, true);
    expect(rec.writeReplay(artifact)).toBe(true);

    const onDisk: unknown = JSON.parse(readFileSync(join(rec.directory, 'replay.json'), 'utf8'));
    expect(isReplayArtifact(onDisk)).toBe(true);
    // the raw prose never made it to disk
    expect(JSON.stringify(onDisk)).not.toContain('must never be recorded');

    const outcome = await replayPreflight(onDisk as never, provider);
    expect(outcome.mismatches).toEqual([]);
    expect(outcome.ok).toBe(true);
  });

  it('reports every mismatch when the recorded expectation no longer holds', async () => {
    const req = BLOCKED();
    const pre = await assessPreflight(req, provider);
    const tampered = buildReplayArtifact({
      runId: 'r',
      engineVersion: 'e',
      catalogFingerprint: 'c',
      requirements: req,
      decisions: [],
      status: 'ready', // wrong on purpose
      blockers: [],
      mayOfferReview: true,
      generationEligible: true,
    });
    const outcome = await replayPreflight(tampered, provider);
    expect(outcome.ok).toBe(false);
    expect(outcome.mismatches.map((m) => m.field)).toContain('status');
    expect(pre.status).toBe('conversation-action-required');
  });

  it('rejects a non-artifact rather than guessing', () => {
    expect(isReplayArtifact({ nope: true })).toBe(false);
    expect(isReplayArtifact(null)).toBe(false);
  });
});
