// The fabricius-ux-guardian skill (PR #79 follow-up) — deterministic proof the skill exists and
// carries its core binding rules: truthfulness, generation blocking, theme decoupling, accessibility,
// and required operator browser review. Source-level, offline, like tests/web-config.test.ts.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const skillPath = fileURLToPath(
  new URL('../.claude/skills/fabricius-ux-guardian/SKILL.md', import.meta.url),
);
const skill = () => readFileSync(skillPath, 'utf8');

describe('.claude/skills/fabricius-ux-guardian — the UX guardian skill', () => {
  it('exists and is named fabricius-ux-guardian', () => {
    expect(skill()).toContain('fabricius-ux-guardian');
  });

  it('carries the truthfulness rules: truth before polish, no demo masquerade, no synthesized "original wording"', () => {
    const text = skill();
    expect(text).toMatch(/truth before visual polish/i);
    expect(text).toMatch(/masquerade/i);
    expect(text).toMatch(/original wording/i);
  });

  it('carries the blocking rules: contradicted interpretation and critical unresolved power/controller block generation', () => {
    const text = skill();
    expect(text).toMatch(/contradict/i);
    expect(text).toMatch(/block/i);
    expect(text).toMatch(/power\/controller|unresolved power/i);
    expect(text).toMatch(/operator-ratified/i);
  });

  it('carries the theme-decoupling rules: semantic tokens only, neutral theme must keep working', () => {
    const text = skill();
    expect(text).toMatch(/semantic tokens/i);
    expect(text).toMatch(/neutral theme/i);
    expect(text).toMatch(/replaceable/i);
  });

  it('carries the accessibility rules: AA, keyboard, visible focus, reduced motion, not colour alone', () => {
    const text = skill();
    expect(text).toMatch(/WCAG AA/i);
    expect(text).toMatch(/keyboard/i);
    expect(text).toMatch(/visible focus/i);
    expect(text).toMatch(/reduced-motion|reduced motion/i);
    expect(text).toMatch(/colou?r alone/i);
  });

  it('carries the operator-review rule: automated tests cannot grant UX approval; browser review before merge', () => {
    const text = skill();
    expect(text).toMatch(/cannot grant UX approval/i);
    expect(text).toMatch(/operator browser review/i);
    expect(text).toMatch(/before merge/i);
  });

  it('carries the rejection conditions (misrepresented capability, buried findings, raw-internal-first, duplicated honesty logic)', () => {
    const text = skill();
    expect(text).toMatch(/misrepresent/i);
    expect(text).toMatch(/buried/i);
    expect(text).toMatch(/duplicat/i);
  });
});
