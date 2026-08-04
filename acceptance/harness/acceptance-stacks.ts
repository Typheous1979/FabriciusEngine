// Acceptance-stack POLICY — the importable half of the harness (the entry, serve-acceptance.ts, is
// wiring + listen only, following the repository's entry-point convention). Everything a test can
// assert lives here: the dedicated ports, the keyless guard, and the replay dependency wiring.

import process from 'node:process';
import { PROVIDER_SECRET_ENV_VARS } from '../../src/supervisor/supervisor-core';
import type { ApiDeps } from '../../src/api/handlers';
import { LlmConversationModule } from '../../src/modules/conversation/conversation-module';
import { ConversationStateMachine } from '../../src/modules/conversation/conversation-state-machine';
import { Interviewer } from '../../src/modules/conversation/interviewer';
import { TrivialRecommender } from '../../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../../src/modules/search/fixture-provider';
import { assessGenerationEligibility } from '../../src/application/generation-eligibility';
import { assessPreflight } from '../../src/application/preflight';
import { loadReplayScenarios } from './replay-fixtures';
import { ReplayLlmClient } from './replay-llm-client';

/** Dedicated localhost-only acceptance ports — deliberately distinct from the operator stack (5176/5177). */
export const ACCEPTANCE_STACKS = {
  replay: { web: 5276, api: 5277 },
  'no-key': { web: 5286, api: 5287 },
} as const;

export type StackName = keyof typeof ACCEPTANCE_STACKS;

/** Acceptance binds loopback only — never an externally reachable interface. */
export const ACCEPTANCE_HOST = '127.0.0.1';

/** The model id the replay stack reports — truthful in the banner, obviously not a provider model. */
export const REPLAY_MODEL = 'deterministic-replay';

/** Fail-closed keyless guard: any provider credential variable present refuses the start. Names are
 *  printed, values never. */
export function guardKeyless(env: NodeJS.ProcessEnv = process.env): string[] {
  return PROVIDER_SECRET_ENV_VARS.filter((name) => {
    const value = env[name];
    return value !== undefined && value !== '';
  });
}

/** The replay stack's ApiDeps — wired exactly like runtime-deps' key-present branch, with the
 *  ReplayLlmClient in the client seat. No AnthropicLlmClient is imported, let alone constructed. */
export function buildReplayDeps(): ApiDeps {
  const client = new ReplayLlmClient(loadReplayScenarios());
  const conversation = new LlmConversationModule(client);
  const interviewer = new Interviewer(client, 'web');
  const stateMachine = new ConversationStateMachine(client);
  const recommender = new TrivialRecommender();
  const provider = new FixtureComponentSearchProvider();
  return {
    model: REPLAY_MODEL,
    keyConfigured: true,
    session: {
      nextTurn: (transcript, missing, extractionFailed, decisions) =>
        interviewer.nextTurn(transcript, missing, extractionFailed, decisions),
      judge: (transcript) => stateMachine.judgeCompletion(transcript),
      extract: (transcript, priorInvalidTags, decisions) =>
        conversation.extract(transcript, priorInvalidTags, decisions),
      recommend: (requirements) => recommender.recommend(requirements, provider),
      eligibility: (requirements) => assessGenerationEligibility(requirements, provider),
      // The CONVERSATIONAL preflight (#94): extract with the SAME module the review uses, then
      // project the SAME deterministic eligibility. An extraction failure yields undefined — the
      // handoff then behaves exactly as before, never a fabricated pass.
      preflight: async (transcript, decisions) => {
        try {
          const requirements = await conversation.extract(transcript, [], decisions);
          return await assessPreflight(requirements, provider, decisions);
        } catch {
          return undefined;
        }
      },
    },
  };
}
