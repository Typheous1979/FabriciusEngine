// Persisted Claude Code tooling configuration (chore/persist-claude-tooling): the operator-installed
// plugin set and the dev-container feature lock must travel WITH the repository, so every clone and
// every container rebuild gets the same tooling. Deterministic, offline, source-level checks in the
// style of tests/web-config.test.ts.
//
// The governance point of the permissions half: .claude/settings.json is a locked governance surface.
// This increment is authorized to add `enabledPlugins` and NOTHING else — so the permission rules are
// pinned here literally. If a future edit widens `allow`, drops a `deny` fence, or changes
// `defaultMode`, these tests fail and the change must be re-authorized rather than merged quietly.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (rel: string): string => readFileSync(root + rel, 'utf8');

interface ClaudeSettings {
  permissions?: {
    allow?: string[];
    deny?: string[];
    ask?: string[];
    defaultMode?: string;
  };
  enabledPlugins?: Record<string, boolean>;
}

const settings = (): ClaudeSettings => JSON.parse(read('.claude/settings.json')) as ClaudeSettings;

// The four plugins the operator installed and this increment is authorized to persist.
const APPROVED_PLUGINS = [
  'security-guidance@claude-plugins-official',
  'frontend-design@claude-plugins-official',
  'typescript-lsp@claude-plugins-official',
  'code-review@claude-plugins-official',
] as const;

// The permission rules exactly as they stand at the authorizing commit — the fence this increment
// must not move.
const EXPECTED_ALLOW = [
  'Bash(npm install)',
  'Bash(npm ci)',
  'Bash(npm run *)',
  'Bash(git add *)',
  'Bash(git commit *)',
  'Bash(git switch *)',
  'Bash(git checkout *)',
  'Bash(git tag *)',
  'Bash(git branch *)',
  'Bash(npx vitest *)',
  'Bash(npx tsc *)',
  'Bash(npx eslint *)',
  'Bash(npx prettier *)',
  'Bash(git push *)',
  'Bash(git fetch *)',
  'Bash(git pull *)',
];

const EXPECTED_DENY = [
  'Read(./.env)',
  'Read(./.env.*)',
  'Read(./**/.env*)',
  'Read(./secrets/**)',
  'Read(./**/*.pem)',
  'Read(./**/*.key)',
  'Read(~/.ssh/**)',
  'Read(~/.aws/**)',
  'Bash(rm -rf *)',
  'Bash(git push --force *)',
  'Bash(sudo *)',
  'Edit(/evals/**)',
  'Write(/evals/**)',
  'MultiEdit(/evals/**)',
  'Edit(/decisions/**)',
  'Write(/decisions/**)',
  'MultiEdit(/decisions/**)',
  'Edit(/SPEC.md)',
  'Write(/SPEC.md)',
  'MultiEdit(/SPEC.md)',
  'Edit(/ARCHITECTURE.md)',
  'Write(/ARCHITECTURE.md)',
  'MultiEdit(/ARCHITECTURE.md)',
  'Edit(/ROADMAP.md)',
  'Write(/ROADMAP.md)',
  'MultiEdit(/ROADMAP.md)',
  'Edit(/CLAUDE.md)',
  'Write(/CLAUDE.md)',
  'MultiEdit(/CLAUDE.md)',
  'Edit(/PROPERTIES.md)',
  'Write(/PROPERTIES.md)',
  'MultiEdit(/PROPERTIES.md)',
];

const EXPECTED_ASK = ['Bash(curl *)', 'Bash(wget *)'];

describe('.claude/settings.json — the approved plugin set is persisted', () => {
  it('enables exactly the four operator-approved plugins', () => {
    const plugins = settings().enabledPlugins ?? {};
    expect(Object.keys(plugins).sort()).toEqual([...APPROVED_PLUGINS].sort());
  });

  it('enables each approved plugin explicitly (true, not merely present)', () => {
    const plugins = settings().enabledPlugins ?? {};
    for (const name of APPROVED_PLUGINS) {
      expect(plugins[name]).toBe(true);
    }
  });

  it('adds no top-level keys beyond $schema, permissions and enabledPlugins', () => {
    const raw = JSON.parse(read('.claude/settings.json')) as Record<string, unknown>;
    expect(Object.keys(raw).sort()).toEqual(['$schema', 'enabledPlugins', 'permissions']);
  });
});

describe('.claude/settings.json — the permission rules are unchanged', () => {
  it('keeps the allow list exactly as authorized (same rules, same order)', () => {
    expect(settings().permissions?.allow).toEqual(EXPECTED_ALLOW);
  });

  it('keeps the deny list exactly as authorized — every locked surface still fenced', () => {
    expect(settings().permissions?.deny).toEqual(EXPECTED_DENY);
  });

  it('keeps the ask list and defaultMode exactly as authorized', () => {
    expect(settings().permissions?.ask).toEqual(EXPECTED_ASK);
    expect(settings().permissions?.defaultMode).toBe('default');
  });

  it('still fences every governance document named by CLAUDE.md', () => {
    const deny = settings().permissions?.deny ?? [];
    for (const surface of [
      '/SPEC.md',
      '/ARCHITECTURE.md',
      '/ROADMAP.md',
      '/CLAUDE.md',
      '/PROPERTIES.md',
      '/evals/**',
      '/decisions/**',
    ]) {
      expect(deny).toContain(`Edit(${surface})`);
      expect(deny).toContain(`Write(${surface})`);
      expect(deny).toContain(`MultiEdit(${surface})`);
    }
  });
});

describe('.devcontainer/devcontainer-lock.json — the lock matches the declared features', () => {
  interface DevContainer {
    features?: Record<string, unknown>;
  }
  interface LockEntry {
    version?: string;
    resolved?: string;
    integrity?: string;
  }
  interface DevContainerLock {
    features?: Record<string, LockEntry>;
  }

  const declared = (): Record<string, unknown> =>
    (JSON.parse(read('.devcontainer/devcontainer.json')) as DevContainer).features ?? {};
  const locked = (): Record<string, LockEntry> =>
    (JSON.parse(read('.devcontainer/devcontainer-lock.json')) as DevContainerLock).features ?? {};

  it('locks exactly the features the dev container declares — no more, no fewer', () => {
    expect(Object.keys(locked()).sort()).toEqual(Object.keys(declared()).sort());
  });

  it('pins every locked feature to a resolved digest (deterministic rebuilds)', () => {
    const entries = Object.entries(locked());
    expect(entries.length).toBeGreaterThan(0);
    for (const [id, entry] of entries) {
      expect(entry.version, `${id} version`).toMatch(/^\d+\.\d+\.\d+$/);
      expect(entry.resolved, `${id} resolved`).toMatch(/^ghcr\.io\/.+@sha256:[0-9a-f]{64}$/);
      expect(entry.integrity, `${id} integrity`).toMatch(/^sha256:[0-9a-f]{64}$/);
    }
  });

  it('carries no secrets and no machine-specific paths', () => {
    const raw = read('.devcontainer/devcontainer-lock.json');
    expect(raw).not.toMatch(/\/Users\/|\/home\/|C:\\\\/);
    expect(raw).not.toMatch(/token|secret|password|credential|Bearer/i);
  });

  // Node is NOT a dev-container feature here — it comes from the base image — so the lock cannot
  // and should not pin it. These two checks are where Node's determinism actually lives.
  it('Node stays pinned by the Dockerfile base image and .nvmrc, not by the feature lock', () => {
    expect(read('.devcontainer/Dockerfile')).toMatch(/^FROM node:24-/m);
    expect(read('.nvmrc').trim()).toBe('24');
    expect(Object.keys(locked()).join(',')).not.toMatch(/features\/node/);
  });
});
