// The keyless canonical gate (issue #86, slice 1) — deterministic source-level checks in the
// tests/web-config.test.ts style, over BOTH halves of the shared design:
//   - scripts/ci-canonical.mjs — the ONE definition of the gate sequence (`npm run ci:canonical`),
//     identical locally, in the devcontainer, and in CI: every canonical stage in CLAUDE.md order,
//     fail-fast, exit-code-propagating, no paid/live/adversary command, no credential reference,
//     no seed or model override, no environment printing;
//   - .github/workflows/ci.yml — the hosting shell: it INVOKES the shared command (never a duplicate
//     step list), keeps the stable check name "CI / Canonical gate", read-only permissions, the
//     required triggers, superseded-run cancellation, SHA-pinned official actions, and the
//     provider-credential guard covering the runtime bridge's COMPLETE secret list (imported —
//     lockstep, not a copy).

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PROVIDER_SECRET_ENV_VARS } from '../src/supervisor/supervisor-core';

const workflow = readFileSync(
  fileURLToPath(new URL('../.github/workflows/ci.yml', import.meta.url)),
  'utf8',
);
const runner = readFileSync(
  fileURLToPath(new URL('../scripts/ci-canonical.mjs', import.meta.url)),
  'utf8',
);
const packageJson = readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8');

describe('.github/workflows/ci.yml — triggers, identity, privilege', () => {
  it('runs on pull_request → main, push → main, and workflow_dispatch', () => {
    expect(workflow).toMatch(/pull_request:\s*\n\s*branches:\s*\[main\]/);
    expect(workflow).toMatch(/push:\s*\n\s*branches:\s*\[main\]/);
    expect(workflow).toMatch(/workflow_dispatch:/);
  });

  it('keeps the STABLE check identity: workflow "CI", job name "Canonical gate"', () => {
    expect(workflow).toMatch(/^name: CI$/m);
    expect(workflow).toMatch(/name: Canonical gate/);
  });

  it('grants read-only contents and nothing else', () => {
    expect(workflow).toMatch(/permissions:\s*\n\s*contents: read/);
    expect(workflow).not.toMatch(/:\s*write/);
  });

  it('cancels superseded runs for the same PR/ref', () => {
    expect(workflow).toMatch(/concurrency:/);
    expect(workflow).toMatch(/github\.event\.pull_request\.number \|\| github\.ref/);
    expect(workflow).toMatch(/cancel-in-progress: true/);
  });

  it('declares an explicit job timeout and a single job (no matrix)', () => {
    expect(workflow).toMatch(/timeout-minutes: \d+/);
    expect(workflow).not.toContain('matrix');
  });

  it('uses the repository Node version via .nvmrc with npm caching', () => {
    expect(workflow).toContain("node-version-file: '.nvmrc'");
    expect(workflow).toMatch(/cache: npm/);
  });
});

describe('.github/workflows/ci.yml — secret and network safety', () => {
  it('references NO repository secrets', () => {
    expect(workflow).not.toContain('secrets.');
  });

  it("the provider-credential guard covers the runtime bridge's COMPLETE secret list", () => {
    for (const name of PROVIDER_SECRET_ENV_VARS) {
      expect(workflow, `guard must name ${name}`).toContain(name);
    }
    expect(workflow).toMatch(/Guard — no provider credentials/);
    expect(workflow).toMatch(/exit 1/);
  });

  it('never ASSIGNS a provider credential (the guard only reads names, indirectly)', () => {
    for (const name of PROVIDER_SECRET_ENV_VARS) {
      // an env-style assignment would be `NAME:` or `NAME=value`
      expect(workflow).not.toMatch(new RegExp(`${name}\\s*:`));
      expect(workflow).not.toMatch(new RegExp(`${name}=[^\\s]`));
    }
  });

  it('runs no paid/live command: no adversary, no cli, no serve, no web:live', () => {
    for (const forbidden of ['npm run adversary', 'npm run cli', 'npm run serve', 'npm run web:live', 'digest']) {
      expect(workflow).not.toContain(forbidden);
    }
  });

  it('checks out without persisted credentials and uploads only the ci-reports logs, briefly', () => {
    expect(workflow).toContain('persist-credentials: false');
    expect(workflow).toMatch(/if: failure\(\)\s*\n\s*uses: actions\/upload-artifact/);
    expect(workflow).toMatch(/path: ci-reports\//);
    expect(workflow).toMatch(/retention-days: \d/);
    // never the working directory, scratchpad content, or environment dumps — judged on the actual
    // upload paths and run commands, not on prose comments
    const paths = [...workflow.matchAll(/^\s*path:\s*(.+)$/gm)].map((m) => m[1].trim());
    expect(paths).toEqual(['ci-reports/', 'test-results/']);
    expect(workflow).not.toMatch(/^\s*run:.*\benv\b\s*>/m);
    expect(workflow).not.toMatch(/^\s*run:.*scratchpad/m);
  });
});

describe('.github/workflows/ci.yml — the keyless browser-acceptance tier (issue #86)', () => {
  it('installs the pinned Playwright Chromium and runs the acceptance suite AFTER the canonical gate', () => {
    const gateAt = workflow.indexOf('npm run ci:canonical');
    const installAt = workflow.indexOf('npx playwright install --with-deps chromium');
    const acceptanceAt = workflow.indexOf('npm run acceptance:keyless');
    expect(gateAt).toBeGreaterThan(-1);
    expect(installAt).toBeGreaterThan(gateAt);
    expect(acceptanceAt).toBeGreaterThan(installAt);
  });

  it('uploads acceptance evidence on failure only, with short retention', () => {
    expect(workflow).toMatch(/name: acceptance-failure-evidence[\s\S]{0,200}path: test-results\//);
    expect(workflow).toMatch(/path: test-results\/[\s\S]{0,80}retention-days: \d/);
  });

  it('the acceptance tier stays keyless: no new secret reference, no live command', () => {
    // the single credential guard above covers the whole job — locked here so a future edit that
    // moves acceptance BEFORE the guard is caught
    const guardAt = workflow.indexOf('Guard — no provider credentials');
    expect(guardAt).toBeGreaterThan(-1);
    expect(workflow.indexOf('npm run acceptance:keyless')).toBeGreaterThan(guardAt);
  });
});

describe('scripts/ci-canonical.mjs — the ONE shared canonical sequence', () => {
  const CANONICAL_ORDER = [
    "['ci']",
    "['run', 'lint']",
    "['run', 'typecheck']",
    "['test']",
    "['run', 'web:build']",
    "['run', 'eval']",
    "['run', 'eval:smoke']",
    "['vitest', 'run', 'tests/properties/']",
  ];

  it('contains every canonical stage in the required order', () => {
    let cursor = -1;
    for (const stage of CANONICAL_ORDER) {
      const at = runner.indexOf(stage);
      expect(at, `${stage} must be present`).toBeGreaterThan(-1);
      expect(at, `${stage} must come after the previous stage`).toBeGreaterThan(cursor);
      cursor = at;
    }
  });

  it('fails fast and propagates the actual stage exit code', () => {
    expect(runner).toContain('process.exit(code)');
    expect(runner).toMatch(/if \(code !== 0\)/);
  });

  it('runs no paid, live-provider, or adversary command and references no credential', () => {
    for (const forbidden of ['adversary', 'digest', "'cli'", 'web:live', "'serve'", 'anthropic']) {
      expect(runner.toLowerCase(), `runner must not contain ${forbidden}`).not.toContain(forbidden.toLowerCase());
    }
    for (const name of PROVIDER_SECRET_ENV_VARS) {
      expect(runner).not.toContain(name);
    }
  });

  it('never prints the environment and overrides no seed or model', () => {
    expect(runner).not.toMatch(/console\.[a-z]+\([^)]*process\.env/);
    expect(runner).not.toContain('PROPERTY_RUNS');
    expect(runner).not.toMatch(/--seed/);
    expect(runner).not.toContain('ANTHROPIC_MODEL');
  });

  it('is wired as npm run ci:canonical via a dependency-free node invocation', () => {
    expect(packageJson).toContain('"ci:canonical": "node scripts/ci-canonical.mjs"');
    expect(runner).toContain("from 'node:child_process'");
    expect(runner).not.toMatch(/from '(?!node:)[a-z@]/); // node: builtins only — no packages
  });
});

describe('.github/workflows/ci.yml — invokes the shared command (no duplicate sequence)', () => {
  it('runs npm run ci:canonical and does NOT maintain its own stage list', () => {
    expect(workflow).toContain('npm run ci:canonical');
    // the workflow must not re-list the gate stages itself (the runner owns them)
    for (const duplicated of ['npm run lint', 'npm run typecheck', 'npm test', 'npm run web:build', 'npm run eval', 'npx vitest run tests/properties/']) {
      expect(workflow, `workflow must not duplicate: ${duplicated}`).not.toContain(duplicated);
    }
  });

  it('leaves the deterministic seeds and frozen eval behavior alone (no overrides)', () => {
    expect(workflow).not.toContain('PROPERTY_RUNS');
    expect(workflow).not.toContain('ANTHROPIC_MODEL');
    // no seed override in any executed command (comments may DESCRIBE the committed seed)
    expect(workflow).not.toMatch(/^\s*run:.*seed/im);
    expect(workflow).not.toMatch(/--seed/);
  });
});

describe('.github/workflows/ci.yml — action pinning', () => {
  it('pins every action to a full 40-hex commit SHA with a version comment', () => {
    const uses = [...workflow.matchAll(/uses:\s*(\S+)(.*)$/gm)];
    expect(uses.length).toBeGreaterThanOrEqual(3);
    for (const [, ref, rest] of uses) {
      expect(ref, `${ref} must be SHA-pinned`).toMatch(/@[0-9a-f]{40}$/);
      expect(rest, `${ref} must carry a version comment`).toMatch(/#\s*v\d/);
      // official GitHub-maintained actions only
      expect(ref.startsWith('actions/')).toBe(true);
    }
  });
});
