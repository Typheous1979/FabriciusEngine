// @vitest-environment happy-dom
// The Phase-1 end-to-end flow, fully deterministic and offline (the demo runtime: scripted client +
// fixture catalog + the real recommender): guided conversation → requirements review → confirm and
// generate → design result. UX-repair shape: the demo drives GUIDED scenario choices (truthful demo,
// no free-form masquerade); the review leads with clarifications and truthful provenance; the result
// leads with the status summary and Required actions BEFORE the parts list, with raw identifiers in
// progressive disclosure. Includes the REAL incompatible NEO-6M-on-5V withheld-power path.

import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { AppShell } from '../src/web/app-shell';
import { buildDemoWebAppDependencies } from '../src/web/demo/demo-runtime';
import {
  POWER_WITHHELD_HEADING,
  COVERAGE_HEADING,
  UNREPRESENTABLE_HEADING,
  CLAIMS_HEADING,
  NOT_CHECKED_HEADING,
  NOT_CHECKED_NOTE,
  UNVERIFIED_SUGGESTION,
} from '../src/presentation/honesty';

afterEach(cleanup);

const GUIDED_OPENER = 'I want a bike GPS tracker with a button, on an Arduino Uno';

async function driveToReview() {
  render(<AppShell deps={buildDemoWebAppDependencies()} />);
  fireEvent.click(screen.getByRole('button', { name: GUIDED_OPENER }));
  await screen.findByRole('list', { name: /conversation transcript/i });
  fireEvent.click(screen.getByRole('button', { name: /review requirements/i }));
  await screen.findByRole('heading', { name: /requirements review/i });
}

describe('guided conversation → requirements review', () => {
  it('shows the review-model fields novice-first with technical detail secondary, truthful provenance, and generation enabled', async () => {
    await driveToReview();

    // What Fabricius understood — novice terms first, enum secondary
    const understood = screen.getByRole('region', { name: /what fabricius understood/i });
    expect(within(understood).getByText(/Sensing \/ data logging/)).toBeTruthy();
    expect(within(understood).getByText(/\(sensor-logger\)/)).toBeTruthy();
    expect(within(understood).getByText(/Arduino Uno-class board/)).toBeTruthy();
    expect(within(understood).getByText(/USB power, 5 V rail/)).toBeTruthy();
    const functions = within(understood).getByRole('list', { name: /requested functions/i });
    expect(within(functions).getAllByText(/× 1/)).toHaveLength(2); // attributed counts
    expect(within(understood).getByText(/\$40/)).toBeTruthy(); // readable constraint

    // No blocking gaps in the demo scenario: power is explicit, so generation is available
    expect(screen.queryByRole('region', { name: /needs clarification/i })).toBeNull();
    expect((screen.getByRole('button', { name: /confirm and generate/i }) as HTMLButtonElement).disabled).toBe(false);

    // Truthful provenance: verbatim user words vs synthesized design notes — never mixed
    const yourWords = screen.getByRole('region', { name: /your words/i });
    expect(within(yourWords).getByText(new RegExp(GUIDED_OPENER))).toBeTruthy();
    const designNotes = screen.getByRole('region', { name: /design notes/i });
    expect(designNotes.textContent).toContain('Bike GPS tracker.');
    expect(yourWords.textContent).not.toContain('Rider asked for a NEO-6M');
  });
});

describe('confirm and generate → design result (the real NEO-6M-on-5V incompatibility)', () => {
  async function driveToResult() {
    await driveToReview();
    fireEvent.click(screen.getByRole('button', { name: /confirm and generate/i }));
    await screen.findByRole('heading', { name: /design result/i });
  }

  it('leads with the status summary and Required actions BEFORE Selected parts; withheld NEO-6M named plainly', async () => {
    await driveToResult();

    // Status summary: Requires attention, with the four counts
    const status = screen.getByRole('region', { name: /design status summary/i });
    expect(within(status).getByText('Requires attention')).toBeTruthy();
    expect(within(status).getByText(/power connections not generated/i)).toBeTruthy();

    // Required actions render BEFORE the Selected parts panel in document order
    const actions = screen.getByRole('region', { name: /required actions/i });
    const parts = screen.getByRole('region', { name: /selected parts/i });
    expect(actions.compareDocumentPosition(parts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(actions.textContent).toContain('NEO-6M');
    expect(actions.textContent).toMatch(/next:/i);

    // Conservation: the withheld part is STILL in the BOM
    expect(within(parts).getByText('NEO-6M')).toBeTruthy();
    expect(within(parts).getByText('ARDUINO-UNO-R3')).toBeTruthy();

    // Withheld power — plainly named by part, with the honest reason
    const withheld = screen.getByRole('region', { name: POWER_WITHHELD_HEADING });
    expect(within(withheld).getByText(/NEO-6M accepts 3\.3V but the rail is 5V/)).toBeTruthy();

    // The standing disclaimer is preserved with the connections
    expect(screen.getByText(UNVERIFIED_SUGGESTION)).toBeTruthy();

    // Empty honest sections stay visible
    const omitted = screen.getByRole('region', { name: COVERAGE_HEADING });
    expect(within(omitted).getByText(/none/i)).toBeTruthy();
    const unrepresentable = screen.getByRole('region', { name: UNREPRESENTABLE_HEADING });
    expect(unrepresentable.textContent).toContain('Bike GPS tracker');

    // Structural checks + the honest ceiling
    const checks = screen.getByRole('region', { name: CLAIMS_HEADING });
    expect(within(checks).getAllByText('not met').length).toBeGreaterThan(0);
    expect(within(checks).queryByText(/passed|validated|✓|✔/)).toBeNull();
    const notChecked = screen.getByRole('region', { name: NOT_CHECKED_HEADING });
    expect(notChecked.textContent).toContain(NOT_CHECKED_NOTE);
  });

  it('raw identifiers (U2.VCC, providers, pin-level nets) are secondary — inside Advanced technical details only', async () => {
    await driveToResult();
    const withheld = screen.getByRole('region', { name: POWER_WITHHELD_HEADING });
    expect(withheld.textContent).not.toContain('.VCC'); // no raw endpoint in the primary section
    const parts = screen.getByRole('region', { name: /selected parts/i });
    expect(parts.textContent).not.toContain('fixture'); // provider labels are advanced detail
    const advanced = document.querySelector('.fx-advanced')!;
    expect(advanced.textContent).toContain('.VCC'); // the raw endpoint lives here
    expect(advanced.textContent).toContain('fixture');
    expect(within(advanced as HTMLElement).getByRole('list', { name: 'nets' })).toBeTruthy();
  });

  it('back navigation returns to review with the data intact', async () => {
    await driveToResult();
    fireEvent.click(screen.getByRole('button', { name: /back to review/i }));
    await screen.findByRole('heading', { name: /requirements review/i });
    expect(screen.getByText(/Arduino Uno-class board/)).toBeTruthy();
  });
});
