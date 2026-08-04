// @vitest-environment happy-dom
// Blocker OWNERSHIP + review-state honesty (final operator review — the BLOCK was ruled correct and
// must not weaken; only the review UX around it was defective):
//   1. every unresolved item is classified conversation-resolvable | catalog-resolvable |
//      design-incompatible, with remediation wording that never tells the user more conversation can
//      verify CATALOG evidence;
//   2. an unestablished power source displays "Power source not established" — never "USB power" or
//      any inferred default;
//   3. unresolved conditions are deduplicated by stable reason code (the source-range condition had
//      appeared twice) while distinct conditions never collapse;
//   4. the completed four-AA/ESP32 scenario stays blocked with ONE catalog-resolvable blocker, and
//      the catalog-proven Pico control stays eligible.

// INTENT SHIFT (operator live review of PR #93): part-specific voltage limits now
// require EXACT identity — a family alone never resolves a module. This scenario has
// always been about this exact board, so it names it; family-only cases are covered
// by tests/power-exact-identity.test.ts.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { AppShell } from '../src/web/app-shell';
import { buildServerWebAppDependencies } from '../src/web/server/server-runtime';
import type { FetchLike } from '../src/web/server/api-client';
import { route } from '../src/api/server';
import type { ApiDeps } from '../src/api/handlers';
import { API_PATHS, initialContinuationState } from '../src/api/contract';
import { assessGenerationEligibility } from '../src/application/generation-eligibility';
import {
  requirementsReviewModel,
  CONVERSATION_RESOLVABLE_REMEDIATION,
  CATALOG_RESOLVABLE_REMEDIATION,
  DESIGN_INCOMPATIBLE_REMEDIATION,
} from '../src/presentation/presentation-model';
import { MockLlmClient } from '../src/shared/llm/mock-llm-client';
import { LlmConversationModule } from '../src/modules/conversation/conversation-module';
import { ConversationStateMachine } from '../src/modules/conversation/conversation-state-machine';
import { Interviewer } from '../src/modules/conversation/interviewer';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { applyRequirementsDefaults, DEFAULT_IO, type Requirements } from '../src/shared/models';

afterEach(cleanup);

const provider = new FixtureComponentSearchProvider();

const espFourAa = (): Requirements =>
  applyRequirementsDefaults({
    projectType: 'other',
    mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
    supply: {
      railVolts: 3.3,
      source: 'battery',
      sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.5, maxVolts: 6.0 },
      transitions: [{ toVolts: 3.3, via: 'board-intrinsic' }],
    },
    io: { ...DEFAULT_IO, digitalIn: 1 },
    functions: ['button'],
    constraints: [{ kind: 'battery-powered', value: true }],
  });

async function reviewModelWithEligibility(req: Requirements) {
  const elig = await assessGenerationEligibility(req, provider);
  return requirementsReviewModel(req, { extraUnresolvedItems: elig.catalogBlockers });
}

// ---- 1. ownership + remediation wording ------------------------------------------------------------

describe('blocker ownership classification', () => {
  it('conversation-resolvable items direct the user back to the conversation', async () => {
    const omitted = applyRequirementsDefaults({
      mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
      supply: { railVolts: 3.3, source: 'battery' },
      functions: ['button'],
      io: { ...DEFAULT_IO, digitalIn: 1 },
    });
    const model = await reviewModelWithEligibility(omitted);
    const range = model.unresolvedItems.find((i) => i.message.match(/battery voltage range/i));
    expect(range?.ownership).toBe('conversation-resolvable');
    expect(range?.remediation).toBe(CONVERSATION_RESOLVABLE_REMEDIATION);
    expect(CONVERSATION_RESOLVABLE_REMEDIATION).toBe(
      'Return to the conversation and provide the missing information.',
    );
  });

  it('catalog-resolvable items NEVER claim conversation can verify catalog evidence', async () => {
    // (intent-shift, flagged: ESP32 now has a modeled VDD path, so the capability-less board here is
    // the Uno-class fixture — the catalog-resolvable class itself is unchanged)
    const unoClaim = applyRequirementsDefaults({
      projectType: 'other',
      // INTENT SHIFT (PR #93): the catalog-resolvable class needs the board KNOWN — an
      // unnamed board is now identity-unknown (conversation-resolvable) instead.
      mcu: { family: 'atmega328-arduino', part: 'ARDUINO-UNO-R3' },
      supply: {
        railVolts: 5,
        source: 'battery',
        sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.5, maxVolts: 6.0 },
        transitions: [{ toVolts: 5, via: 'board-intrinsic' }],
      },
      io: { ...DEFAULT_IO, digitalIn: 1 },
      functions: ['button'],
      constraints: [{ kind: 'battery-powered', value: true }],
    });
    const model = await reviewModelWithEligibility(unoClaim);
    const catalog = model.unresolvedItems.find((i) => i.ownership === 'catalog-resolvable');
    expect(catalog).toBeDefined();
    expect(catalog?.message).toMatch(/no modeled power-input path/i);
    expect(catalog?.remediation).toBe(CATALOG_RESOLVABLE_REMEDIATION);
    expect(CATALOG_RESOLVABLE_REMEDIATION).toMatch(/not yet verified in the catalog/);
    expect(CATALOG_RESOLVABLE_REMEDIATION).toMatch(/catalog-supported controller|catalog coverage/);
    expect(CATALOG_RESOLVABLE_REMEDIATION).not.toMatch(/conversation/i);
  });

  it('design-incompatible items require the arrangement to change', async () => {
    // A PROVEN violation: nominal 6 V against the Pico's modeled 5.5 V VSYS maximum.
    const violated = applyRequirementsDefaults({
      mcu: { family: 'rp2040', part: 'RASPBERRY-PI-PICO' },
      supply: {
        railVolts: 3.3,
        source: 'battery',
        sourceVolts: { nominalVolts: 6, minVolts: 4.5, maxVolts: 6.6 },
        transitions: [{ toVolts: 3.3, via: 'board-intrinsic', inputPath: 'VSYS' }],
      },
      functions: ['button'],
      io: { ...DEFAULT_IO, digitalIn: 1 },
    });
    const model = await reviewModelWithEligibility(violated);
    const incompatible = model.unresolvedItems.find((i) => i.ownership === 'design-incompatible');
    expect(incompatible).toBeDefined();
    expect(incompatible?.message).toMatch(/accepts at most 5\.5\s?V/i);
    expect(incompatible?.remediation).toBe(DESIGN_INCOMPATIBLE_REMEDIATION);
    expect(DESIGN_INCOMPATIBLE_REMEDIATION).toMatch(/change|different/i);
  });
});

// ---- 2. no fabricated source -----------------------------------------------------------------------

describe('premature review state', () => {
  it('an unestablished source displays "Power source not established" — never USB', () => {
    const model = requirementsReviewModel(
      applyRequirementsDefaults({ supply: { railVolts: 0, source: 'unspecified' }, functions: [] }),
    );
    expect(model.supply.sourceLabel).toBe('Power source not established');
    expect(model.supply.sourceLabel).not.toMatch(/usb/i);
    expect(model.power).toBeUndefined(); // no fabricated range or conversion details
  });

  it('the extraction guidance forbids inferring a power source', async () => {
    const { buildExtractionPrompt } = await import('../src/modules/conversation/conversation-module');
    const prompt = buildExtractionPrompt({ turns: [] });
    expect(prompt).toMatch(/never guess or infer the power source/i);
    expect(prompt).toMatch(/"unspecified"/);
  });
});

// ---- 3. dedup by reason code -----------------------------------------------------------------------

describe('unresolved deduplication', () => {
  it('the missing source-range condition appears exactly ONCE (sync + chain verdict share a code)', async () => {
    // Engaged, nominal-only battery: the sync review rule AND the chain verdict both describe the
    // unbounded range — one root cause, one line.
    const nominalOnly = applyRequirementsDefaults({
      mcu: { family: 'rp2040', part: 'RASPBERRY-PI-PICO' },
      supply: {
        railVolts: 3.3,
        source: 'battery',
        sourceVolts: { nominalVolts: 4.5 },
        transitions: [{ toVolts: 3.3, via: 'board-intrinsic', inputPath: 'VSYS' }],
      },
      functions: ['button'],
      io: { ...DEFAULT_IO, digitalIn: 1 },
    });
    const model = await reviewModelWithEligibility(nominalOnly);
    const rangeItems = model.unresolvedItems.filter((i) => i.message.match(/range is not established|range not established/i));
    expect(rangeItems).toHaveLength(1);
    expect(model.blocking).toBe(true);
  });

  it('distinct conditions never collapse: two unproven rails stay two items', async () => {
    const twoRails = applyRequirementsDefaults({
      mcu: { family: 'rp2040', part: 'RASPBERRY-PI-PICO' },
      supply: {
        railVolts: 3.3,
        source: 'battery',
        rails: [{ volts: 9 }, { volts: 12 }],
        sourceVolts: { chemistry: 'alkaline', cellCount: 3 },
        transitions: [{ toVolts: 3.3, via: 'board-intrinsic', inputPath: 'VSYS' }],
      },
      functions: ['button'],
      io: { ...DEFAULT_IO, digitalIn: 1 },
    });
    const model = await reviewModelWithEligibility(twoRails);
    expect(model.unresolvedItems.filter((i) => i.message.includes('9V rail'))).toHaveLength(1);
    expect(model.unresolvedItems.filter((i) => i.message.includes('12V rail'))).toHaveLength(1);
  });
});

// ---- 4/5. the completed scenario end to end, and the proven control --------------------------------

function liveDeps(extracted: unknown): ApiDeps {
  const client = new MockLlmClient({ complete: 'Tell me more.', structured: extracted });
  const conversation = new LlmConversationModule(client);
  const interviewer = new Interviewer(client);
  const stateMachine = new ConversationStateMachine();
  const recommender = new TrivialRecommender();
  return {
    model: 'fake-model-for-tests',
    keyConfigured: true,
    session: {
      nextTurn: (t, m, f) => interviewer.nextTurn(t, m, f),
      judge: (t) => stateMachine.judgeCompletion(t),
      extract: (t, prior) => conversation.extract(t, prior),
      recommend: (r) => recommender.recommend(r, provider),
      eligibility: (r) => assessGenerationEligibility(r, provider),
    },
  };
}

const routedFetch = (deps: ApiDeps): FetchLike => async (path, init) => {
  const body = init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as unknown);
  const result = await route(deps, init?.method ?? 'GET', path, body);
  return { ok: result.status < 400, status: result.status, json: async () => result.body } as Response;
};

async function driveToReview(extracted: unknown) {
  render(
    <AppShell
      deps={buildServerWebAppDependencies({
        fetchFn: routedFetch(liveDeps(extracted)),
        keyConfigured: true,
        model: 'fake-model-for-tests',
      })}
    />,
  );
  fireEvent.change(screen.getByLabelText(/your message/i), { target: { value: 'as discussed' } });
  fireEvent.click(screen.getByRole('button', { name: /^send$/i }));
  await screen.findByRole('list', { name: /conversation transcript/i });
  fireEvent.click(screen.getByRole('button', { name: /review requirements/i }));
  await screen.findByRole('heading', { name: /requirements review/i });
}

describe('the completed four-AA/ESP32 scenario', () => {
  it('stays blocked — now with ONE design-incompatible blocker (proven VDD violation); source and claim stay visible', async () => {
    // Intent-shift (power-source-hardware slice, flagged): the ESP32 module's honest VDD path makes
    // the claimed conversion PROVEN incompatible — the blocker upgrades catalog-resolvable → design-
    // incompatible. Blocking, dedup, and visibility semantics are unchanged.
    await driveToReview({ ...espFourAa(), notes: 'esp32 clock' });

    // source details remain visible, the conversion remains a labeled claim
    const power = screen.getByRole('region', { name: /power details/i });
    expect(power.textContent).toMatch(/alkaline/i);
    expect(power.textContent).toMatch(/4\.5/);
    expect(power.textContent).toMatch(/not .*verified|unverified/i);

    // exactly one blocker, design-incompatible, with its remediation — never the conversation claim
    const unresolved = screen.getByRole('list', { name: /unresolved items/i });
    const items = within(unresolved).getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]?.textContent).toMatch(/accepts at most 3\.6\s?V/i);
    expect(items[0]?.textContent).toContain(DESIGN_INCOMPATIBLE_REMEDIATION);
    expect(items[0]?.textContent).not.toContain(CONVERSATION_RESOLVABLE_REMEDIATION);

    const generate = screen.getByRole('button', { name: /confirm and generate/i }) as HTMLButtonElement;
    expect(generate.disabled).toBe(true);
    fireEvent.click(generate);
    expect(screen.queryByRole('heading', { name: /design result/i })).toBeNull();
  });

  it('POST /api/generate stays blocked (409 generation-blocked, no design)', async () => {
    const gate = await route(liveDeps(espFourAa()), 'POST', API_PATHS.generate, {
      requirements: espFourAa(),
      state: initialContinuationState(),
    });
    expect(gate.status).toBe(409);
    expect(gate.body).toMatchObject({ ok: false, error: { code: 'generation-blocked' } });
    expect(gate.body).not.toHaveProperty('design');
  });
});

describe('the catalog-proven control stays eligible', () => {
  it('Pico + bounded 3×AA + modeled VSYS: no blockers, generation enabled', async () => {
    const pico = applyRequirementsDefaults({
      mcu: { family: 'rp2040', part: 'RASPBERRY-PI-PICO' },
      supply: {
        railVolts: 3.3,
        source: 'battery',
        sourceVolts: { chemistry: 'alkaline', cellCount: 3 },
        transitions: [{ toVolts: 3.3, via: 'board-intrinsic', inputPath: 'VSYS' }],
      },
      functions: ['button'],
      io: { ...DEFAULT_IO, digitalIn: 1 },
    });
    const model = await reviewModelWithEligibility(pico);
    expect(model.unresolvedItems).toEqual([]);
    expect(model.blocking).toBe(false);
  });
});
