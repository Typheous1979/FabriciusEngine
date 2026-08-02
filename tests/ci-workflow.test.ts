// The keyless canonical-gate workflow (issue #86, slice 1) — deterministic source-level checks in the
// tests/web-config.test.ts style. The contract under lock:
//   - the stable check name "CI / Canonical gate" (branch protection will reference it post-merge);
//   - triggers: pull_request → main, push → main, workflow_dispatch;
//   - least privilege (contents: read only) and superseded-run cancellation;
//   - HERMETIC: no repository secrets referenced, the provider-credential guard covers the runtime
//     bridge's COMPLETE secret list (imported — lockstep, not a copy), and no paid/live command runs;
//   - the canonical commands in CLAUDE.md order;
//   - every action pinned to a full immutable commit SHA with a version comment.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PROVIDER_SECRET_ENV_VARS } from '../src/supervisor/supervisor-core';

const workflow = readFileSync(
  fileURLToPath(new URL('../.github/workflows/ci.yml', import.meta.url)),
  'utf8',
);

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
    expect(paths).toEqual(['ci-reports/']);
    expect(workflow).not.toMatch(/^\s*run:.*\benv\b\s*>/m);
    expect(workflow).not.toMatch(/^\s*run:.*scratchpad/m);
  });
});

describe('.github/workflows/ci.yml — the canonical command sequence', () => {
  const CANONICAL_ORDER = [
    'npm ci',
    'npm run lint',
    'npm run typecheck',
    'npm test',
    'npm run web:build',
    'npm run eval 2',
    'npm run eval:smoke',
    'npx vitest run tests/properties/',
  ];

  it('contains every canonical command in the required order', () => {
    let cursor = -1;
    for (const command of CANONICAL_ORDER) {
      const at = workflow.indexOf(command);
      expect(at, `${command} must be present`).toBeGreaterThan(-1);
      expect(at, `${command} must come after the previous gate`).toBeGreaterThan(cursor);
      cursor = at;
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
