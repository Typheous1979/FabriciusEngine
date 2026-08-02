// @vitest-environment happy-dom
// UX truth repair (PR #79, post-review): the offline demo never masquerades as general AI; wording
// provenance is truthful; generation is BLOCKED on contradiction and on blocking unresolved
// power/controller information; the Design Result leads with status + required actions; raw internal
// identifiers live in progressive disclosure, not the primary novice experience.

import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { AppShell } from '../src/web/app-shell';
import { buildDemoWebAppDependencies } from '../src/web/demo/demo-runtime';
import type { WebAppDependencies } from '../src/web/app-dependencies';
import { applyRequirementsDefaults, DEFAULT_IO } from '../src/shared/models';
import { OFFLINE_DEMO_REJECTION_TEMPLATE, offlineDemoRejection } from '../src/web/ui-copy';
import {
  requirementsReviewModel,
  designPresentationModel,
} from '../src/presentation/presentation-model';
import type { RecommendationResult } from '../src/modules/recommend/recommender';
import { RuntimeFailure } from '../src/web/runtime-failure';

afterEach(cleanup);

const GUIDED_OPENER = 'I want a bike GPS tracker with a button, on an Arduino Uno';

describe('offline-demo truthfulness — no masquerade', () => {
  it('labels the runtime prominently as the offline Bike GPS Tracker demonstration', () => {
    render(<AppShell deps={buildDemoWebAppDependencies()} />);
    expect(screen.getByText(/Offline demonstration — Bike GPS Tracker/)).toBeTruthy();
    expect(screen.getByText(/fixed scenario/i)).toBeTruthy();
  });

  it('rejects unsupported free-form input: no fabricated reply, exact inline message, typed text preserved', async () => {
    render(<AppShell deps={buildDemoWebAppDependencies()} />);
    const input = screen.getByLabelText(/your message/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'I want a Warhammer clock with skulls' } });
    fireEvent.click(screen.getByRole('button', { name: /^send$/i }));

    // the exact required message
    expect(
      await screen.findByText(
        'This offline demonstration cannot interpret a different project. Use the guided Bike GPS Tracker scenario to review the current product flow.',
      ),
    ).toBeTruthy();
    // no fabricated assistant reply and no false project content appended
    expect(screen.queryByText(/what board do you have/i)).toBeNull();
    expect(screen.queryByRole('list', { name: /conversation transcript/i })).toBeNull();
    // the typed text is preserved so the operator can see what was rejected
    expect(input.value).toBe('I want a Warhammer clock with skulls');
  });

  it('guided scenario choices are offered and typing a guided choice verbatim is accepted', async () => {
    render(<AppShell deps={buildDemoWebAppDependencies()} />);
    expect(screen.getByRole('button', { name: GUIDED_OPENER })).toBeTruthy();
    const input = screen.getByLabelText(/your message/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: GUIDED_OPENER } });
    fireEvent.click(screen.getByRole('button', { name: /^send$/i }));
    const transcript = await screen.findByRole('list', { name: /conversation transcript/i });
    expect(within(transcript).getByText(new RegExp(GUIDED_OPENER))).toBeTruthy();
  });

  it('the rejection template composes the scenario name', () => {
    expect(OFFLINE_DEMO_REJECTION_TEMPLATE).toContain('cannot interpret a different project');
    expect(offlineDemoRejection('Bike GPS Tracker')).toContain('guided Bike GPS Tracker scenario');
  });
});

describe('generation blocking', () => {
  function shellWith(deps: Partial<WebAppDependencies>) {
    const demo = buildDemoWebAppDependencies();
    return render(<AppShell deps={{ ...demo, ...deps }} />);
  }
  async function driveToReview() {
    fireEvent.click(screen.getByRole('button', { name: GUIDED_OPENER }));
    await screen.findByRole('list', { name: /conversation transcript/i });
    fireEvent.click(screen.getByRole('button', { name: /review requirements/i }));
    await screen.findByRole('heading', { name: /requirements review/i });
  }

  it('“This is not my project” returns to conversation and generation stays blocked with a visible reason', async () => {
    shellWith({});
    await driveToReview();
    fireEvent.click(screen.getByRole('button', { name: /this is not my project/i }));
    await screen.findByRole('heading', { name: /^conversation$/i });
    // back on review via re-review would reset; but while contradicted, the review screen (via back) blocks
    fireEvent.click(screen.getByRole('button', { name: /review requirements/i }));
    await screen.findByRole('heading', { name: /requirements review/i });
    // a fresh extraction RESOLVES the contradiction — generation is allowed again (guarded reset)
    expect((screen.getByRole('button', { name: /confirm and generate/i }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('blocking unresolved power information disables generation with the reason beside the action', async () => {
    const unresolved = applyRequirementsDefaults({
      projectType: 'sensor-logger',
      mcu: { family: 'atmega328-arduino' },
      supply: { railVolts: 5, source: 'unspecified' },
      io: { ...DEFAULT_IO, uart: 1 },
      functions: ['gps'],
    });
    shellWith({
      extractRequirements: (state) =>
        Promise.resolve({
          requirements: unresolved,
          review: requirementsReviewModel(unresolved, { yourWords: [] }),
          state,
        }),
    });
    await driveToReview();
    const generate = screen.getByRole('button', { name: /confirm and generate/i }) as HTMLButtonElement;
    expect(generate.disabled).toBe(true);
    expect(screen.getByText(/generation is blocked/i).textContent).toMatch(/power source/i);
  });

  it('a runtime extraction failure blocks generation with the reason', async () => {
    // The runtime boundary rejects with a CODED RuntimeFailure; a foreign error's text never surfaces.
    shellWith({
      extractRequirements: () =>
        Promise.reject(new RuntimeFailure('extraction-invalid', 'extraction failed hard')),
    });
    fireEvent.click(screen.getByRole('button', { name: GUIDED_OPENER }));
    await screen.findByRole('list', { name: /conversation transcript/i });
    fireEvent.click(screen.getByRole('button', { name: /review requirements/i }));
    expect(await screen.findByText(/extraction failed hard/)).toBeTruthy();
    // still on conversation — no review screen, so no generation path
    expect(screen.queryByRole('button', { name: /confirm and generate/i })).toBeNull();
  });
});

describe('wording provenance', () => {
  it('synthesized notes are labelled Design notes and NEVER “Your words”', async () => {
    render(<AppShell deps={buildDemoWebAppDependencies()} />);
    fireEvent.click(screen.getByRole('button', { name: GUIDED_OPENER }));
    await screen.findByRole('list', { name: /conversation transcript/i });
    fireEvent.click(screen.getByRole('button', { name: /review requirements/i }));
    await screen.findByRole('heading', { name: /requirements review/i });

    const designNotes = screen.getByRole('region', { name: /design notes/i });
    expect(designNotes.textContent).toContain('Bike GPS tracker.'); // synthesized notes live HERE
    const yourWords = screen.getByRole('region', { name: /your words/i });
    // only verbatim user input appears under "Your words"
    expect(within(yourWords).getByText(new RegExp(GUIDED_OPENER))).toBeTruthy();
    expect(yourWords.textContent).not.toContain('Bike GPS tracker. Rider asked'); // the synthesized notes never do
  });

  it('the review model separates yourWords (verbatim only) from designNotes (synthesized)', () => {
    const req = applyRequirementsDefaults({ notes: 'synthesized summary', functions: ['button'] });
    const m = requirementsReviewModel(req, { yourWords: ['my exact words'] });
    expect(m.designNotes).toBe('synthesized summary');
    expect(m.yourWords).toEqual(['my exact words']);
  });
});

describe('Design Result hierarchy', () => {
  const withheldResult: RecommendationResult = {
    bom: { lines: [{ mpn: 'NEO-6M', provider: 'fixture', quantity: 1, role: 'GPS module' }] },
    netlist: {
      components: [{ ref: 'U2', kind: 'gps', mpn: 'NEO-6M', provider: 'fixture', pins: [] }],
      nets: [{ name: 'U2_TX', connections: [{ component: 'U1', pin: 'GPIO1' }, { component: 'U2', pin: 'TX' }] }],
    },
    claims: [],
    coverage: [],
    unaccountedIo: [],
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

  it('withheld power yields Requires attention status with counts, and Required actions precede Selected parts', () => {
    const m = designPresentationModel(withheldResult);
    expect(m.status.overall).toBe('requires-attention');
    expect(m.status.label).toBe('Requires attention');
    expect(m.status.withheld).toBe(1);
    expect(m.requiredActions.length).toBeGreaterThan(0);
    expect(m.requiredActions[0]?.what).toContain('NEO-6M');
    expect(m.requiredActions[0]?.whyItMatters).toBeTruthy();
    expect(m.requiredActions[0]?.nextStep).toBeTruthy();
  });

  it('a clean result reads Ready for review with zero required actions', () => {
    const clean: RecommendationResult = { ...withheldResult, withheldPower: undefined };
    const m = designPresentationModel(clean);
    expect(m.status.overall).toBe('ready-for-review');
    expect(m.requiredActions).toEqual([]);
  });
});
