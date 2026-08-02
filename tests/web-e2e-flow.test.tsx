// @vitest-environment happy-dom
// The Phase-1 end-to-end flow, fully deterministic and offline (the demo runtime: scripted LLM +
// fixture catalog + the real recommender): conversation → requirements review → generate → design
// result. EVOLVES tests/ui-artifact.test.tsx (the retired single-shot ChatApp flow): the same offline
// stack now drives the three-state product surface, with strictly more assertions — including the
// REAL incompatible NEO-6M-on-5V case rendering "Power connections not generated".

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

async function driveToReview() {
  render(<AppShell deps={buildDemoWebAppDependencies()} />);
  fireEvent.change(screen.getByLabelText(/your message/i), {
    target: { value: 'I want a bike GPS tracker with a button, on an Arduino Uno' },
  });
  fireEvent.click(screen.getByRole('button', { name: /^send$/i }));
  await screen.findByText(/what board|review the requirements/i);
  fireEvent.click(screen.getByRole('button', { name: /review requirements/i }));
  await screen.findByRole('heading', { name: /requirements review/i });
}

describe('conversation → requirements review', () => {
  it('shows every review-model field: purpose, controller, supply, functions+counts, constraints, unresolved callout, and verbatim wording', async () => {
    await driveToReview();

    expect(screen.getByText(/sensor-logger/)).toBeTruthy(); // purpose
    expect(screen.getByText(/atmega328-arduino/)).toBeTruthy(); // controller family
    expect(screen.getByText(/5\s*V/)).toBeTruthy(); // rail volts
    expect(screen.getByText(/unspecified/)).toBeTruthy(); // supply source, honestly shown
    const functions = screen.getByRole('list', { name: /requested functions/i });
    expect(within(functions).getByText(/gps/)).toBeTruthy();
    expect(within(functions).getByText(/button/)).toBeTruthy();
    expect(within(functions).getAllByText(/×\s*1/)).toHaveLength(2); // attributed counts
    expect(screen.getByText(/\$40/)).toBeTruthy(); // budget constraint, readable

    // Unresolved information called out BEFORE generation (req 17)
    const unresolved = screen.getByRole('region', { name: /unresolved information/i });
    expect(within(unresolved).getByText(/power source/i)).toBeTruthy();

    // Original user wording, verbatim, exactly where the schema carries it (notes)
    expect(
      screen.getByText(
        'Bike GPS tracker. Rider asked for a NEO-6M GPS module and one handlebar button; power source still undecided.',
      ),
    ).toBeTruthy();
  });
});

describe('review → generate → design result (the real NEO-6M-on-5V incompatibility)', () => {
  async function driveToResult() {
    await driveToReview();
    fireEvent.click(screen.getByRole('button', { name: /generate design/i }));
    await screen.findByRole('heading', { name: /design result/i });
  }

  it('separates all seven sections, renders the withheld NEO-6M power tie, and keeps the honesty framing', async () => {
    await driveToResult();

    // 1. Selected parts — the withheld part is STILL in the BOM (conservation)
    const parts = screen.getByRole('region', { name: /selected parts/i });
    expect(within(parts).getByText('NEO-6M')).toBeTruthy();
    expect(within(parts).getByText('ARDUINO-UNO-R3')).toBeTruthy();
    expect(within(parts).getByText('TS-1187A-B')).toBeTruthy();

    // 2. Generated connections + the standing unverified disclaimer
    const connections = screen.getByRole('region', { name: /generated connections/i });
    expect(within(connections).getAllByRole('listitem').length).toBeGreaterThan(0);
    expect(screen.getByText(UNVERIFIED_SUGGESTION)).toBeTruthy();

    // 3. Power connections not generated — the REAL withheld 3.3V-on-5V tie
    const withheld = screen.getByRole('region', { name: POWER_WITHHELD_HEADING });
    expect(within(withheld).getByText(/NEO-6M accepts 3\.3V but the rail is 5V/)).toBeTruthy();

    // 4. Requested items omitted (empty here — and honestly shown as empty, not hidden)
    const omitted = screen.getByRole('region', { name: COVERAGE_HEADING });
    expect(within(omitted).getByText(/none/i)).toBeTruthy();

    // 5. Discussed but not representable — the verbatim design notes land here
    const unrepresentable = screen.getByRole('region', { name: UNREPRESENTABLE_HEADING });
    expect(within(unrepresentable).getByText(/Bike GPS tracker/)).toBeTruthy();

    // 6. Structural checks — the rail check reads "not met" (text, not colour)
    const checks = screen.getByRole('region', { name: CLAIMS_HEADING });
    expect(within(checks).getAllByText('not met').length).toBeGreaterThan(0);
    expect(within(checks).queryByText(/passed|validated|✓|✔/)).toBeNull();

    // 7. What was not checked — the honest ceiling
    const notChecked = screen.getByRole('region', { name: NOT_CHECKED_HEADING });
    expect(within(notChecked).getByText(NOT_CHECKED_NOTE)).toBeTruthy();
  });

  it('back navigation returns to review with the data intact', async () => {
    await driveToResult();
    fireEvent.click(screen.getByRole('button', { name: /back to review/i }));
    await screen.findByRole('heading', { name: /requirements review/i });
    expect(screen.getByText(/atmega328-arduino/)).toBeTruthy();
  });
});
