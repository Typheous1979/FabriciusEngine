// Theme architecture (Phase 1 UX Foundation): a semantic token CONTRACT consumed by theme-neutral
// components, with theme VALUES confined to per-theme files. Both shipped themes (cyberpunk default,
// neutral reference) must implement every required token — proving components can be rethemed without
// modification — and reduced-motion handling lives in the theme-agnostic contract.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { REQUIRED_THEME_TOKENS } from '../src/web/themes/token-contract';

const themesDir = fileURLToPath(new URL('../src/web/themes/', import.meta.url));
const read = (rel: string): string => readFileSync(themesDir + rel, 'utf8');

/** Custom-property NAMES a css file DEFINES (`--x:` declarations, not var() uses). */
function definedTokens(css: string): Set<string> {
  return new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
}

describe('the semantic token contract', () => {
  it('names every required category: surfaces, text, accents, borders, status, feedback, spacing, typography, radius, elevation, focus, motion', () => {
    const joined = REQUIRED_THEME_TOKENS.join('\n');
    for (const probe of [
      '--color-bg',
      '--color-surface',
      '--color-text',
      '--color-text-muted',
      '--color-accent',
      '--color-border',
      '--color-status-met',
      '--color-status-not-met',
      '--color-status-unknown',
      '--color-warn',
      '--color-error',
      '--color-success',
      '--space-',
      '--font-',
      '--radius',
      '--shadow-elev',
      '--focus-ring',
      '--motion-',
    ]) {
      expect(joined).toContain(probe);
    }
  });

  it('cyberpunk (default) implements EVERY required token', () => {
    const defined = definedTokens(read('cyberpunk/theme.css'));
    const missing = REQUIRED_THEME_TOKENS.filter((t) => !defined.has(t));
    expect(missing).toEqual([]);
  });

  it('neutral (reference) implements EVERY required token — retheming needs no component change', () => {
    const defined = definedTokens(read('neutral/theme.css'));
    const missing = REQUIRED_THEME_TOKENS.filter((t) => !defined.has(t));
    expect(missing).toEqual([]);
  });

  it('reduced-motion handling is present in the theme-agnostic contract', () => {
    expect(read('contract.css')).toContain('prefers-reduced-motion');
  });

  it('theme values stay in theme files: contract.css defines no color values, only structure + consumption', () => {
    // The contract may DECLARE structural tokens' documentation but not hardcode theme colors: no hex
    // color literals outside the two theme files.
    expect(read('contract.css')).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
