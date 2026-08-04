// @vitest-environment happy-dom
// The power-chain blocker INSIDE the live runtime bridge (PR #82 integration pass): the exact live
// finding — Pico + "four AA ≈ 6 V" + a claimed intrinsic 6→3.3 conversion — must block generation end
// to end. React shell → server runtime → injected fetch → the REAL router → the REAL handlers → the
// REAL extraction validator (fake LLM emitting the four-AA shape) → the REAL recommender. No socket,
// no key, no special case anywhere: the blocking flows from requirementsReviewModel and
// assessPowerChain exactly as it does for the CLI.

// INTENT SHIFT (operator live review of PR #93): part-specific voltage limits now
// require EXACT identity — a family alone never resolves a module. This scenario has
// always been about this exact board, so it names it; family-only cases are covered
// by tests/power-exact-identity.test.ts.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { AppShell } from '../src/web/app-shell';
import { buildServerWebAppDependencies } from '../src/web/server/server-runtime';
import type { FetchLike } from '../src/web/server/api-client';
import { route } from '../src/api/server';
import type { ApiDeps } from '../src/api/handlers';
import { API_PATHS, initialContinuationState } from '../src/api/contract';
import { MockLlmClient } from '../src/shared/llm/mock-llm-client';
import { LlmConversationModule } from '../src/modules/conversation/conversation-module';
import { ConversationStateMachine } from '../src/modules/conversation/conversation-state-machine';
import { Interviewer } from '../src/modules/conversation/interviewer';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { assessGenerationEligibility } from '../src/application/generation-eligibility';
import { applyRequirementsDefaults, DEFAULT_IO } from '../src/shared/models';

afterEach(cleanup);

// The EXACT live scenario as extraction now represents it: nominal-only "about 6 V", declared 6 V and
// 3.3 V rails, and the claimed onboard conversion recorded as a transition CLAIM.
const FOUR_AA_PICO = {
  projectType: 'other',
  mcu: { family: 'rp2040', part: 'RASPBERRY-PI-PICO' },
  supply: {
    railVolts: 3.3,
    source: 'battery',
    rails: [{ volts: 6 }, { volts: 3.3 }],
    sourceVolts: { nominalVolts: 6 },
    transitions: [{ toVolts: 3.3, via: 'board-intrinsic', inputPath: 'VSYS' }],
  },
  io: { ...DEFAULT_IO, uart: 1, digitalIn: 1 },
  functions: ['gps', 'button'],
  functionCounts: { gps: 1, button: 1 },
  constraints: [{ kind: 'battery-powered', value: true }],
  notes: 'Wall clock. PAM8302 amplifier described on the 6 V battery rail.',
};

function liveDeps(): ApiDeps {
  const client = new MockLlmClient({ complete: 'Tell me about the power.', structured: FOUR_AA_PICO });
  const conversation = new LlmConversationModule(client);
  const interviewer = new Interviewer(client);
  const stateMachine = new ConversationStateMachine();
  const recommender = new TrivialRecommender();
  const provider = new FixtureComponentSearchProvider();
  return {
    model: 'fake-model-for-tests',
    keyConfigured: true,
    session: {
      nextTurn: (t, missing, failed) => interviewer.nextTurn(t, missing, failed),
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

describe('the four-AA/Pico scenario blocks generation in the live runtime', () => {
  async function driveToReview() {
    render(
      <AppShell
        deps={buildServerWebAppDependencies({
          fetchFn: routedFetch(liveDeps()),
          keyConfigured: true,
          model: 'fake-model-for-tests',
        })}
      />,
    );
    fireEvent.change(screen.getByLabelText(/your message/i), {
      target: { value: 'A wall clock on a Pico with four AA batteries, about 6 volts' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^send$/i }));
    await screen.findByRole('list', { name: /conversation transcript/i });
    fireEvent.click(screen.getByRole('button', { name: /review requirements/i }));
    await screen.findByRole('heading', { name: /requirements review/i });
  }

  it('Requirements Review explains the unresolved power chain and DISABLES generation', async () => {
    await driveToReview();
    const generate = screen.getByRole('button', { name: /confirm and generate/i }) as HTMLButtonElement;
    expect(generate.disabled).toBe(true);
    const reason = screen.getByText(/generation is blocked/i).textContent ?? '';
    expect(reason).toMatch(/battery voltage range not established/i);
    expect(reason).toMatch(/chemistry and cell count|minimum–maximum/i);
    // no misleading feasibility blessing anywhere on the screen
    expect(document.body.textContent).not.toContain('battery-feasible');
  });

  it('bypassing review still yields a BLOCKED outcome from the server (defence in depth)', async () => {
    // Straight to the generate endpoint with the extracted requirements — no review screen involved.
    const requirements = applyRequirementsDefaults(FOUR_AA_PICO as never);
    const gate = await route(liveDeps(), 'POST', API_PATHS.generate, {
      requirements,
      state: initialContinuationState(),
    });
    // The server-side eligibility gate refuses outright with the typed code…
    expect(gate.status).toBe(409);
    expect(gate.body).toMatchObject({ ok: false, error: { code: 'generation-blocked' } });
    expect((gate.body as { error: { message: string } }).error.message).toMatch(/power|range|rail/i);

    // …and even the raw recommender (review gate bypassed entirely) produces a Blocked result with
    // every power tie withheld and no battery-feasible claim — proven in tests/power-chain-feasibility;
    // here we assert the live wiring exposes the same recommender, not a fork.
    const result = await new TrivialRecommender().recommend(requirements, new FixtureComponentSearchProvider());
    expect(result.powerChain?.status).toBe('violated');
    expect(JSON.stringify(result.claims)).not.toContain('battery-feasible');
  });
});
