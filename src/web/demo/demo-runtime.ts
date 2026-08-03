// The deterministic offline demo runtime (Phase 1 UX Foundation) — one of exactly TWO implementations
// of WebAppDependencies, and the ONLY place the demo wires concrete implementations: the scripted
// DemoLlmClient behind the REAL LlmConversationModule (extraction validation exercised for real), the
// REAL TrivialRecommender, and the fixture catalog. Screens/shell/app-state consume the interface only
// (guard-tested). Network-free by construction — no key, no live API, no HTTP, ever.
//
// TRUTH: capabilities declare this runtime as offline-demo with a fixed scenario and NO free-form
// support — the shell renders the demonstration banner, offers the guided choices, and rejects
// unsupported input instead of letting the script masquerade as general AI. This runtime is never
// substituted for local-live: a live failure surfaces as a live failure (the composition root picks the
// runtime once, from an explicit signal, and never falls back).
//
// It composes the SAME canonical presentation models the server composes, so both runtimes hand the
// shell identical shapes and no screen ever derives a domain decision.

import { LlmConversationModule } from '../../modules/conversation/conversation-module';
import { ExtractionValidationError } from '../../modules/conversation/conversation-module';
import { TrivialRecommender } from '../../modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../../modules/search/fixture-provider';
import { enrichWithSessionHonesty, recoveryMessage } from '../../application/interview-session';
import { assessGenerationEligibility } from '../../application/generation-eligibility';
import { requirementsReviewModel, designPresentationModel } from '../../presentation/presentation-model';
import type { ContinuationState } from '../../api/contract';
import type { TranscriptTurn } from '../../modules/conversation/conversation-module';
import type { WebAppDependencies } from '../app-dependencies';
import { RuntimeFailure } from '../runtime-failure';
import {
  DemoLlmClient,
  DEMO_SCENARIO_NAME,
  DEMO_SCENARIO_DESCRIPTION,
  DEMO_GUIDED_REPLIES,
} from './demo-llm-client';

export function buildDemoWebAppDependencies(): WebAppDependencies {
  const client = new DemoLlmClient();
  const conversation = new LlmConversationModule(client);
  const recommender = new TrivialRecommender();
  const provider = new FixtureComponentSearchProvider();

  return {
    capabilities: {
      mode: 'offline-demo',
      scenarioName: DEMO_SCENARIO_NAME,
      scenarioDescription: DEMO_SCENARIO_DESCRIPTION,
      supportsFreeForm: false,
      guidedReplies: (turns: TranscriptTurn[]): string[] => {
        const userTurns = turns.filter((t) => t.role === 'user').length;
        return [...(DEMO_GUIDED_REPLIES[Math.min(userTurns, DEMO_GUIDED_REPLIES.length - 1)] ?? [])];
      },
    },

    nextAssistantReply: async (state: ContinuationState) => {
      const reply = await client.complete();
      return {
        reply,
        state: {
          ...state,
          transcript: { turns: [...state.transcript.turns, { role: 'assistant', content: reply }] },
          extractionFailed: false,
        },
      };
    },

    extractRequirements: async (state: ContinuationState) => {
      try {
        const requirements = await conversation.extract(state.transcript, state.invalidTags);
        // The demo runs the SAME preflight over the fixture catalog — one gate, two runtimes.
        const eligibility = await assessGenerationEligibility(requirements, provider);
        return {
          requirements,
          review: requirementsReviewModel(requirements, {
            yourWords: state.transcript.turns.filter((t) => t.role === 'user').map((t) => t.content),
            extraUnresolvedItems: eligibility.catalogBlockers,
            resolvedPower: eligibility.resolvedPower,
          }),
          state: { ...state, extractionFailed: false },
        };
      } catch (err) {
        // The demo runs the REAL extraction validator, so it can genuinely fail — and when it does it
        // fails the same recoverable way the live runtime does, with the same wording.
        if (err instanceof ExtractionValidationError) {
          const invalidTags = [...new Set([...state.invalidTags, ...err.invalidTags])];
          throw new RuntimeFailure(
            'extraction-invalid',
            recoveryMessage(invalidTags, state.extractionFailed),
            { ...state, invalidTags, extractionFailed: true },
            invalidTags,
          );
        }
        throw new RuntimeFailure('model-output-invalid', 'The demonstration script produced an unusable response.');
      }
    },

    generate: async (requirements, state) => {
      try {
        const result = await recommender.recommend(requirements, provider);
        return designPresentationModel(enrichWithSessionHonesty(result, state.invalidTags));
      } catch {
        throw new RuntimeFailure('recommendation-failed', 'The demonstration could not generate a design.');
      }
    },
  };
}
