// The governance meta-test (M7 Part C, Option B). /PROPERTIES.md is the WRITE-LOCKED, operator-authored
// registry of ratified property statements — an exam, like evals/. Loop-writable test code in this
// directory EXECUTES properties; it may not cite an ID the operator has not ratified. This test scans
// every sibling property test for `describe('P<n> …')` citations and asserts each cited ID appears as a
// `## P<n> —` heading in /PROPERTIES.md. The file being ABSENT is likewise red: an unratified ID set must
// never gate silently. (The expectRules spirit: drift between the executed and the ratified is a failure,
// not a warning.)

import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';

describe('property-ID registry — implemented ⊆ ratified (PROPERTIES.md)', () => {
  it('every property ID cited in tests/properties is ratified in /PROPERTIES.md', () => {
    const registryPath = resolve(process.cwd(), 'PROPERTIES.md');
    expect(
      existsSync(registryPath),
      'PROPERTIES.md is missing — the operator must place the ratified registry (M7 Part C) before property tests may gate',
    ).toBe(true);
    const registry = readFileSync(registryPath, 'utf8');

    const dir = resolve(process.cwd(), 'tests/properties');
    const cited = new Set<string>();
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.test.ts'))) {
      const source = readFileSync(join(dir, file), 'utf8');
      for (const match of source.matchAll(/describe\(\s*['"`](P\d+)\b/g)) {
        cited.add(match[1]);
      }
    }
    expect(cited.size).toBeGreaterThan(0); // the scan itself must be alive

    for (const id of [...cited].sort()) {
      expect(
        registry,
        `property ${id} is cited in tests/properties but not ratified in PROPERTIES.md`,
      ).toMatch(new RegExp(`^## ${id} — `, 'm'));
    }
  });
});
