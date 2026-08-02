// @vitest-environment happy-dom
// Accessibility fundamentals (Phase 1 UX Foundation): skip link, landmarks, progress stepper,
// keyboard-visible focus moved to each screen's heading on transition, labeled inputs, and status
// meaning carried by TEXT + glyph — never by colour alone. Deterministic and offline (demo runtime).

import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { AppShell } from '../src/web/app-shell';
import { StatusBadge } from '../src/web/primitives/status-badge';
import { buildDemoWebAppDependencies } from '../src/web/demo/demo-runtime';

afterEach(cleanup);

describe('shell accessibility fundamentals', () => {
  it('has a skip link to the main landmark, a banner, and a progress stepper with the current step marked', () => {
    render(<AppShell deps={buildDemoWebAppDependencies()} />);
    const skip = screen.getByRole('link', { name: /skip to main content/i });
    expect(skip.getAttribute('href')).toBe('#main');
    expect(screen.getByRole('main').id).toBe('main');
    expect(screen.getByRole('banner')).toBeTruthy();
    const stepper = screen.getByRole('navigation', { name: /progress/i });
    const current = stepper.querySelectorAll('[aria-current="step"]');
    expect(current).toHaveLength(1);
    expect(current[0]?.textContent).toMatch(/conversation/i);
  });

  it('the message input is label-associated and the actions are real buttons', () => {
    render(<AppShell deps={buildDemoWebAppDependencies()} />);
    const input = screen.getByLabelText(/your message/i);
    expect(input.tagName).toBe('INPUT');
    expect(screen.getByRole('button', { name: /^send$/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /review requirements/i })).toBeTruthy();
  });

  it('moves keyboard focus to the screen heading on a state transition (review), and marks its step current', async () => {
    render(<AppShell deps={buildDemoWebAppDependencies()} />);
    fireEvent.change(screen.getByLabelText(/your message/i), {
      target: { value: 'I want a bike GPS tracker with a button, on an Arduino Uno' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^send$/i }));
    await screen.findByText(/what board|review the requirements/i);
    fireEvent.click(screen.getByRole('button', { name: /review requirements/i }));
    const heading = await screen.findByRole('heading', { name: /requirements review/i });
    expect(document.activeElement).toBe(heading); // focus lands on the new screen's heading
    const stepper = screen.getByRole('navigation', { name: /progress/i });
    const current = stepper.querySelectorAll('[aria-current="step"]');
    expect(current[0]?.textContent).toMatch(/requirements review/i);
  });
});

describe('status meaning is never colour-only', () => {
  it('StatusBadge renders the honesty word as TEXT plus a decorative glyph, keyed by data-status', () => {
    render(<StatusBadge status="violated" word="not met" />);
    const badge = screen.getByText('not met').closest('[data-status]')!;
    expect(badge.getAttribute('data-status')).toBe('violated');
    const glyph = badge.querySelector('[aria-hidden="true"]');
    expect(glyph).toBeTruthy(); // glyph is decorative; the WORD carries the meaning
    expect(badge.textContent).toContain('not met');
  });

  it('all three statuses carry distinct words and distinct glyphs', () => {
    render(
      <div>
        <StatusBadge status="satisfied" word="met" />
        <StatusBadge status="violated" word="not met" />
        <StatusBadge status="unknown" word="not determined" />
      </div>,
    );
    const glyphs = [...document.querySelectorAll('[data-status] [aria-hidden="true"]')].map((g) => g.textContent);
    expect(new Set(glyphs).size).toBe(3);
    expect(screen.getByText('met')).toBeTruthy();
    expect(screen.getByText('not met')).toBeTruthy();
    expect(screen.getByText('not determined')).toBeTruthy();
  });
});
