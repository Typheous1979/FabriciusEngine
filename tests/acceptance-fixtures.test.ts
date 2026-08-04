// The keyless acceptance tier's DETERMINISTIC foundations, locked inside the canonical gate:
// every replay fixture is schema-valid and its requirements payload passes the REAL shared
// Requirements validator; the harness constructs no provider client and guards its keylessness;
// the acceptance surface never touches the operator stack's fixed ports (5176/5177).
//
// The browser suite itself (npm run acceptance:keyless) is a SEPARATE tier — this file only pins
// the invariants the canonical gate can check without a browser.

import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { loadReplayScenarios } from '../acceptance/harness/replay-fixtures';
import { ACCEPTANCE_STACKS } from '../acceptance/harness/acceptance-stacks';
import { applyRequirementsDefaults, validateRequirements } from '../src/shared/models';

const read = (path: string): string => readFileSync(path, 'utf8');

describe('acceptance replay fixtures — schema-valid, reviewed test evidence', () => {
  const scenarios = loadReplayScenarios();

  it('loads every fixture with unique keys and validated envelopes', () => {
    expect(scenarios.size).toBe(25);
  });

  it('every requirements payload passes the REAL shared Requirements validator', () => {
    for (const [key, s] of scenarios) {
      if (s.requirements !== undefined) {
        const result = validateRequirements(applyRequirementsDefaults(s.requirements));
        expect(result.valid, `fixture ${JSON.stringify(key)} must validate: ${result.errors.join('; ')}`).toBe(
          true,
        );
      }
    }
  });

  it('the audio scenarios carry the operator wording verbatim: alias, refusal, forbidden support', () => {
    const tone = [...scenarios.values()].find((s) => s.requirements?.audio?.amplifierPart === 'TI TPA711');
    expect(tone).toBeDefined();
    const direct = [...scenarios.values()].find((s) => s.requirements?.audio?.amplifierRefused === true);
    expect(direct?.requirements?.audio?.directToController).toBe(true);
    const mp3 = [...scenarios.values()].find((s) => s.requirements?.audio?.capability === 'music-playback');
    expect(mp3?.requirements?.audio?.forbiddenSupport).toEqual(['SD card', 'MP3 decoder', 'codec']);
  });

  it('the delayed and failing fixtures stay bounded (deterministic, no open-ended waits)', () => {
    for (const s of scenarios.values()) {
      expect(s.delayMs ?? 0).toBeLessThanOrEqual(10_000);
      expect(s.failuresBeforeSuccess ?? 0).toBeLessThanOrEqual(3);
    }
  });
});

describe('acceptance harness — keyless by construction', () => {
  const entry = read('acceptance/harness/serve-acceptance.ts');
  const stacks = read('acceptance/harness/acceptance-stacks.ts');
  const replayClient = read('acceptance/harness/replay-llm-client.ts');

  it('imports and constructs no provider SDK client anywhere in the harness', () => {
    for (const source of [entry, stacks, replayClient]) {
      expect(source).not.toMatch(/new AnthropicLlmClient/);
      expect(source).not.toMatch(/from '[^']*anthropic-llm-client'/);
      expect(source).not.toContain('@anthropic-ai');
    }
  });

  it('fails immediately when any provider credential variable is present', () => {
    expect(stacks).toContain('PROVIDER_SECRET_ENV_VARS');
    expect(entry).toContain('guardKeyless');
    expect(entry).toMatch(/process\.exit\(1\)/);
  });

  it('binds localhost-only acceptance ports, distinct from the operator stack (5176/5177)', () => {
    expect(stacks).toContain("'127.0.0.1'");
    const ports = Object.values(ACCEPTANCE_STACKS).flatMap((s) => [s.web, s.api]);
    expect(new Set(ports).size).toBe(ports.length);
    for (const port of ports) {
      expect([5176, 5177]).not.toContain(port);
    }
  });

  it('a scripted replay failure is provider-style, never the model-output classification', () => {
    // classifyProviderError keys on a stable message prefix only real client errors carry — the
    // replay throws a plain transport-style Error so the handler answers provider-unavailable
    expect(replayClient).toContain('scripted provider transport failure');
  });
});

describe('acceptance scripts — wired and preflighted', () => {
  const packageJson = read('package.json');
  const runner = read('scripts/acceptance-keyless.mjs');

  it('exposes the two contract scripts', () => {
    expect(packageJson).toContain('"acceptance:install": "playwright install chromium"');
    expect(packageJson).toContain('"acceptance:keyless": "node scripts/acceptance-keyless.mjs"');
  });

  it('fails with the exact install instruction when the browser binary is missing', () => {
    expect(runner).toContain('npm run acceptance:install');
    expect(runner).toMatch(/process\.exit\(1\)/);
  });

  it('the Playwright config keeps determinism and failure-only evidence', () => {
    const config = read('playwright.config.ts');
    expect(config).toContain('workers: 1');
    expect(config).toContain('retries: 0');
    expect(config).toContain("trace: 'retain-on-failure'");
    expect(config).toContain("screenshot: 'only-on-failure'");
    expect(config).toContain("video: 'off'");
    expect(config).toContain('reuseExistingServer: false');
  });
});
