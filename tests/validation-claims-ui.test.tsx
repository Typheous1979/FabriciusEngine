// @vitest-environment happy-dom
// The validation seam's UI honesty contract (ADR-0014), EVOLVED intent-preserving from the retired
// ArtifactView to DesignResultScreen over the canonical presentation model: claims still render
// ALONGSIDE the standing "unverified suggestion" disclaimer (never replaced); each claim is
// tier-labeled and names what was checked; a verdict is NEVER a bare checkmark / "validated" /
// "passed" / "failed". Strictly MORE is asserted than before: the withheld-power section (which the
// retired ArtifactView was missing) and the what-was-not-checked ceiling now render too.
import { afterEach, describe, it, expect } from 'vitest';
import { render, screen, within, cleanup } from '@testing-library/react';
import { DesignResultScreen } from '../src/web/screens/design-result-screen';
import { designPresentationModel } from '../src/presentation/presentation-model';
import {
  UNACCOUNTED_IO_HEADING,
  CLAIMS_HEADING,
  POWER_WITHHELD_HEADING,
  NOT_CHECKED_HEADING,
  NOT_CHECKED_NOTE,
} from '../src/presentation/honesty';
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
  unaccountedIo: [],
};

const renderResult = (r: RecommendationResult) =>
  render(<DesignResultScreen model={designPresentationModel(r)} onBackToReview={() => undefined} />);

describe('DesignResultScreen — validation claims render honestly (ADR-0014 seam)', () => {
  it('renders claims ALONGSIDE the standing unverified-suggestion disclaimer', () => {
    renderResult(result);
    // (a) the disclaimer is STILL present (claims augment it, never replace it)
    expect(screen.getByText(/Unverified suggestion/)).toBeTruthy();
    expect(screen.getByText(/not an electrically-checked schematic/)).toBeTruthy();
    // the claims region is named by the structural-ceiling heading, with the caveat beneath it
    const seam = screen.getByRole('region', { name: CLAIMS_HEADING });
    expect(seam.textContent).toContain('Structural wiring checks (not a safety review)');
    expect(seam.textContent).toContain('structural checks only');
    // (b) claims render, tier-labeled, naming what was checked, with the honesty verdict words
    const items = within(screen.getByRole('list', { name: 'claims' })).getAllByRole('listitem');
    expect(items.length).toBe(2);
    const text = items.map((li) => li.textContent ?? '').join(' || ');
    expect(text).toContain('Structural'); // tier label visible on each claim
    expect(text).toContain('no dangling refs'); // names what was checked (scope)
    expect(items[0]?.textContent).toContain('met'); // satisfied -> "met" (not "passed")
    expect(items[1]?.textContent).toContain('not met'); // violated -> "not met" (not "failed")
  });

  it('a claim verdict is never a bare checkmark, "validated", "passed", or "failed"', () => {
    renderResult(result);
    const text = screen.getByRole('list', { name: 'claims' }).textContent ?? '';
    expect(text).not.toMatch(/validated/i);
    expect(text).not.toContain('✓');
    expect(text).not.toContain('✔');
    expect(text).not.toContain('passed');
    expect(text).not.toContain('failed');
    expect(text).toContain('Structural check'); // honest, tier-named wording ("met"/"not met") instead
  });

  it('NEW: the what-was-not-checked ceiling always renders', () => {
    renderResult(result);
    const section = screen.getByRole('region', { name: NOT_CHECKED_HEADING });
    expect(section.textContent).toContain(NOT_CHECKED_NOTE);
  });
});

// #42 Part 2a: the unaccounted-io lines — web parity with the plain-text renderer, same honesty source
// (UNACCOUNTED_IO_HEADING), shown ONLY when non-empty (now a subsection of the omitted panel).
describe('DesignResultScreen — unaccounted io renders only when non-empty (#42 Part 2a)', () => {
  it('shows the subsection with the shared heading and the declared-not-asserted line shape', () => {
    const withAudit: RecommendationResult = {
      ...result,
      unaccountedIo: [
        {
          field: 'analogIn',
          declared: 3,
          request: '3 analog inputs (from the conversation)',
          reason:
            'no part in this list uses an analog input — if you asked for knobs, sliders, or plain-voltage sensors, they are missing here; if you did not, this may be over-counted',
        },
      ],
    };
    renderResult(withAudit);
    expect(screen.getByText(UNACCOUNTED_IO_HEADING)).toBeTruthy();
    const list = screen.getByRole('list', { name: 'unaccounted io lines' });
    expect(list.textContent).toContain('3 analog inputs (from the conversation)');
    expect(list.textContent).toContain('may be over-counted');
  });

  it('renders NO unaccounted-io heading when empty', () => {
    renderResult(result);
    expect(screen.queryByText(UNACCOUNTED_IO_HEADING)).toBeNull();
  });
});

// #22 fail-closed: the withheld-power section the retired ArtifactView lacked — web/text divergence closed.
describe('DesignResultScreen — withheld power connections render with endpoint and reason', () => {
  it('shows the withheld tie under the shared heading; empty case renders an explicit "(none)"', () => {
    const withWithheld: RecommendationResult = {
      ...result,
      withheldPower: [
        {
          source: '5V rail (declared)',
          sourceVoltage: [5],
          destComponent: 'U2',
          destPin: 'VCC',
          destAcceptedVoltage: 3.3,
          status: 'violated',
          reason: 'NEO-6M accepts 3.3V but the rail is 5V — a compatible rail or a conversion path is required',
          resolutionKind: 'compatible-rail-required',
        },
      ],
    };
    renderResult(withWithheld);
    const section = screen.getByRole('region', { name: POWER_WITHHELD_HEADING });
    // primary section names the part plainly; the raw endpoint is progressive-disclosure detail
    expect(section.textContent).toContain('NEO-6M accepts 3.3V but the rail is 5V');
    expect(section.textContent).not.toContain('U2.VCC');
    expect(document.querySelector('.fx-advanced')?.textContent).toContain('U2.VCC');

    cleanup();
    renderResult(result);
    const empty = screen.getByRole('region', { name: POWER_WITHHELD_HEADING });
    expect(empty.textContent).toContain('(none)');
  });
});
