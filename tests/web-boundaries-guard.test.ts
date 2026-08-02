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
