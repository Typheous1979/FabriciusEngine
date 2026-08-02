// Local web-serving configuration (Phase 1 UX Foundation, PR #79 follow-up): the dev server must be
// reachable from the HOST browser when Fabricius runs inside its dev container. Deterministic
// source-level checks: vite binds externally on the FIXED port 5176 with strictPort (an occupied port
// fails clearly — never a silent fallback that breaks forwarding instructions), the dev container
// forwards that port with a clear label, and the local-web-review skill exists with its safety
// constraints intact.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (rel: string): string => readFileSync(root + rel, 'utf8');

describe('vite.config.ts — fixed, externally-reachable dev server', () => {
  const config = () => read('vite.config.ts');

  it('binds 0.0.0.0 so the host browser can reach the container', () => {
    expect(config()).toContain("host: '0.0.0.0'");
  });

  it('uses the FIXED port 5176', () => {
    expect(config()).toContain('port: 5176');
  });

  it('enables strictPort — an occupied port fails clearly instead of drifting to another port', () => {
    expect(config()).toContain('strictPort: true');
  });
});

describe('.devcontainer/devcontainer.json — port forwarding for the host browser', () => {
  const dc = () => JSON.parse(read('.devcontainer/devcontainer.json')) as {
    forwardPorts?: number[];
    portsAttributes?: Record<string, { label?: string; onAutoForward?: string }>;
  };

  it('forwards port 5176', () => {
    expect(dc().forwardPorts).toContain(5176);
  });

  it('labels the forward "Fabricius Web" and opens the browser on auto-forward', () => {
    const attrs = dc().portsAttributes?.['5176'];
    expect(attrs?.label).toBe('Fabricius Web');
    expect(attrs?.onAutoForward).toBe('openBrowser');
  });
});

describe('.claude/skills/local-web-review — the UX-review skill with its safety constraints', () => {
  const skill = () => read('.claude/skills/local-web-review/SKILL.md');

  it('exists and is named local-web-review', () => {
    expect(skill()).toContain('local-web-review');
  });

  it('carries the safety constraints: never kill without approval, never claim the page loaded without evidence', () => {
    const text = skill();
    expect(text).toMatch(/never kill/i);
    expect(text).toMatch(/never claim .*loaded/i);
    expect(text).toMatch(/operator approval/i);
  });

  it('carries the UX-review checklist and the screenshot request', () => {
    const text = skill();
    for (const item of [
      'Conversation',
      'Requirements Review',
      'Design Result',
      'responsive width',
      'keyboard navigation',
      'browser-console errors',
      'screenshot',
    ]) {
      expect(text.toLowerCase()).toContain(item.toLowerCase());
    }
  });

  it('pins the fixed port and the readiness evidence rule', () => {
    const text = skill();
    expect(text).toContain('5176');
    expect(text).toContain('0.0.0.0:5176');
  });
});
