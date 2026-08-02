// Boundary guards (Phase 1 UX Foundation), enforced mechanically:
//   1. HONESTY SINGLE-SOURCE — src/web source may not re-type honesty headings/disclaimers; the words
//      reach React only through honesty.ts via the canonical presentation model.
//   2. DEPENDENCY INJECTION — screens/app-state/shell/primitives may not import the scripted demo LLM,
//      the fixture provider, or a recommender implementation directly; only main.tsx/demo wire them.
//   3. THEME NEUTRALITY — no component references a concrete theme; theme values live in themes/ only.

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const webDir = fileURLToPath(new URL('../src/web/', import.meta.url));

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...sourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

const allWebSources = () => sourceFiles(webDir);

// The honesty literals that must never be re-typed in web source (they live in honesty.ts and arrive
// through the presentation model). Substrings chosen to be stable and unambiguous.
const HONESTY_LITERALS = [
  'Structural wiring checks',
  'not an electrical-correctness or safety check',
  'Unverified suggestion — not an electrically-checked schematic',
  'Requested but not in the catalog',
  'Declared connections nothing in this list uses',
  'Discussed but not representable as parts',
  'Power connections not generated',
  'recorded in the design notes',
];

describe('honesty wording is single-sourced (no duplicated literals in src/web)', () => {
  it('no web source file contains a honesty heading or disclaimer literal', () => {
    const offenders: string[] = [];
    for (const file of allWebSources()) {
      const text = readFileSync(file, 'utf8');
      for (const literal of HONESTY_LITERALS) {
        if (text.includes(literal)) {
          offenders.push(`${file} contains "${literal}"`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('dependency-injection boundary (screens must be runtime-replaceable)', () => {
  const FORBIDDEN_SPECIFIERS = [
    'demo/',
    'demo-runtime',
    'demo-llm-client',
    'trivial-recommender',
    'fixture-provider',
    'mock-llm-client',
    'anthropic-llm-client',
    // The local runtime bridge widens the fence: a bounded area may not reach the SERVER, the CLI, the
    // application seam, a provider SDK, or HTTP either. Those belong to the composition areas
    // (main.tsx, demo/, server/) — a screen that could speak HTTP could also carry a credential.
    '@anthropic-ai',
    'api/server',
    'api/serve',
    'api/runtime-deps',
    'api/handlers',
    'node:http',
    'node:child_process',
    'node:process',
    'src/cli/',
    '../cli/',
    'application/interview-session',
    'supervisor',
    'server/api-client',
    'server/server-runtime',
  ];
  const BOUNDED_AREAS = ['app-state.ts', 'app-shell.tsx', 'screens', 'primitives'];

  it('screens/app-state/shell/primitives never import concrete LLM/provider/recommender implementations', () => {
    const offenders: string[] = [];
    for (const file of allWebSources()) {
      const inBounds = BOUNDED_AREAS.some((area) => file.includes(`${webDir}${area}`) || file.includes(join(webDir, area)));
      if (!inBounds) continue;
      const text = readFileSync(file, 'utf8');
      for (const spec of FORBIDDEN_SPECIFIERS) {
        if (text.includes(spec)) {
          offenders.push(`${file} references "${spec}"`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('an injectable WebAppDependencies boundary exists and the shell consumes it', () => {
    const depsSource = readFileSync(join(webDir, 'app-dependencies.ts'), 'utf8');
    expect(depsSource).toContain('export interface WebAppDependencies');
    const shell = readFileSync(join(webDir, 'app-shell.tsx'), 'utf8');
    expect(shell).toContain('WebAppDependencies');
  });
});

describe('credential isolation (no browser code may read, carry or send a provider secret)', () => {
  // The rules are about CODE, not prose: operator-facing copy is allowed to TELL the operator to set
  // ANTHROPIC_API_KEY (that instruction is the honest thing to show when no key is configured). What
  // must not exist is any path by which the browser could READ, HOLD or SEND one.

  it('no browser code reads a process environment — the bundle has no env to read a key from', () => {
    const offenders = allWebSources().filter((f) => /process\s*\.\s*env/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('no build-time env key is credential-shaped (Vite inlines those into the shipped bundle)', () => {
    const offenders: string[] = [];
    for (const file of [...allWebSources(), fileURLToPath(new URL('../src/web/vite-env.d.ts', import.meta.url))]) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/VITE_[A-Z0-9_]+/g)) {
        if (/KEY|TOKEN|SECRET|CREDENTIAL|PASSWORD/.test(match[0])) {
          offenders.push(`${file} exposes ${match[0]} to the bundle`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('no browser code holds a credential-shaped identifier or literal', () => {
    const offenders: string[] = [];
    for (const file of allWebSources()) {
      const text = readFileSync(file, 'utf8');
      for (const pattern of [/\bapiKey\b/, /\bapi_key\b/, /sk-ant-[A-Za-z0-9]/, /Bearer\s+\$\{/]) {
        if (pattern.test(text)) offenders.push(`${file} matches ${String(pattern)}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('NO web source imports a provider SDK or client — it cannot reach the bundle at all', () => {
    const offenders: string[] = [];
    for (const file of allWebSources()) {
      const text = readFileSync(file, 'utf8');
      for (const spec of [...text.matchAll(/from '([^']+)'/g)].map((m) => m[1])) {
        if (/@anthropic-ai|anthropic-llm-client|\/api\/(server|serve|runtime-deps)|^node:/.test(spec)) {
          offenders.push(`${file} imports ${spec}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('no browser code SETS an authorization-style request header', () => {
    const offenders: string[] = [];
    for (const file of allWebSources()) {
      const text = readFileSync(file, 'utf8');
      // An object key or a headers.set() call — the two ways a header actually gets attached.
      if (/['"]?(authorization|x-api-key)['"]?\s*:/i.test(text) || /\.set\(\s*['"](authorization|x-api-key)/i.test(text)) {
        offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('only the server composition area speaks HTTP — screens and the shell never call fetch', () => {
    const offenders: string[] = [];
    for (const file of allWebSources()) {
      if (file.includes(join(webDir, 'server')) || file.endsWith('main.tsx')) continue;
      const text = readFileSync(file, 'utf8');
      if (/\bfetch\s*\(/.test(text) || text.includes('XMLHttpRequest') || text.includes('WebSocket')) {
        offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('theme neutrality (components carry no theme values)', () => {
  it('no component outside themes/ or main.tsx references the cyberpunk theme by name', () => {
    const offenders: string[] = [];
    for (const file of allWebSources()) {
      if (file.includes(join(webDir, 'themes')) || file.endsWith('main.tsx')) continue;
      if (readFileSync(file, 'utf8').toLowerCase().includes('cyberpunk')) {
        offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);
  });
});
