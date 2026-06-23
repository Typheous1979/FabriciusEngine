// @vitest-environment happy-dom
// The validation seam's UI honesty contract (ADR-0014): claims render ALONGSIDE the standing
// "unverified suggestion" disclaimer (it is not replaced); each claim is tier-labeled and names what
// was checked; a satisfied claim is NEVER a bare checkmark or the word "validated".
import { afterEach, describe, it, expect } from 'vitest';
import { render, screen, within, cleanup } from '@testing-library/react';
import { ArtifactView } from '../src/web/artifact-view';
import type { RecommendationResult } from '../src/modules/recommend/recommender';

afterEach(cleanup);

const result: RecommendationResult = {
  bom: { lines: [{ mpn: 'ESP32-WROOM-32', provider: 'fixture', quantity: 1, role: 'mcu' }] },
  netlist: { components: [], nets: [{ name: 'VCC', connections: [] }] },
  claims: [
    {
      verifierId: 'netlist-graph',
      tier: 'structural',
      status: 'satisfied',
      scope: 'no dangling refs; no floating power/GND pin; no power/GND short',
    },
    {
      verifierId: 'pullup-present',
      tier: 'structural',
      status: 'violated',
      scope: 'I2C bus declared but no pull-up resistor to VCC found',
    },
  ],
  coverage: [],
};

describe('ArtifactView — validation claims render honestly (ADR-0014 seam)', () => {
  it('renders claims ALONGSIDE the standing unverified-suggestion disclaimer', () => {
    render(<ArtifactView result={result} />);
    // (a) the disclaimer is STILL present (claims augment it, never replace it)
    expect(screen.getByText(/Unverified suggestion/)).toBeTruthy();
    expect(screen.getByText(/not an electrically-checked schematic/)).toBeTruthy();
    // the header names the structural ceiling, and the standing caveat is present beneath it
    const seam = screen.getByRole('region', { name: 'validation claims' });
    expect(seam.textContent).toContain('Structural wiring checks (not a safety review)');
    expect(seam.textContent).toContain('structural checks only');
    // (b) claims render, tier-labeled, naming what was checked
    const items = within(screen.getByRole('list', { name: 'claims' })).getAllByRole('listitem');
    expect(items.length).toBe(2);
    const text = items.map((li) => li.textContent ?? '').join(' || ');
    expect(text).toContain('Structural'); // tier label visible on each claim
    expect(text).toContain('no dangling refs'); // names what was checked (scope)
    expect(text).toContain('power/GND short: met'); // satisfied -> "met" (not "passed")
    expect(text).toContain('VCC found: not met'); // violated -> "not met" (not "failed")
  });

  it('a claim verdict is never a bare checkmark, "validated", "passed", or "failed"', () => {
    render(<ArtifactView result={result} />);
    const text = screen.getByRole('list', { name: 'claims' }).textContent ?? '';
    expect(text).not.toMatch(/validated/i);
    expect(text).not.toContain('✓');
    expect(text).not.toContain('✔');
    // the reframed verdicts: "passed"/"failed" must NOT appear as claim verdicts
    expect(text).not.toContain('passed');
    expect(text).not.toContain('failed');
    expect(text).toContain('Structural check'); // honest, tier-named wording ("met"/"not met") instead
  });
});
