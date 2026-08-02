// The deterministic offline demo runtime (Phase 1 UX Foundation) — the ONLY place the web wires
// concrete implementations: the scripted DemoLlmClient behind the REAL LlmConversationModule
// (extraction validation exercised for real), the REAL TrivialRecommender, and the fixture catalog.
// Screens/shell/app-state consume the WebAppDependencies interface only (guard-tested); a future
// server-backed runtime replaces this module at the same boundary with zero screen changes.
// Network-free by construction — no key, no live API, ever.
//
// TRUTH: capabilities declare this runtime as offline-demo with a fixed scenario and NO free-form
// support — the shell renders the demonstration banner, offers the guided choices, and rejects
// unsupported input instead of letting the script masquerade as general AI.

import { LlmConversationModule } from '../../modules/conversation/conversation-module';
import { TrivialRecommender } from '../../modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../../modules/search/fixture-provider';
import type { Transcript } from '../../modules/conversation/conversation-module';
import type { WebAppDependencies } from '../app-dependencies';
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
      guidedReplies: (transcript: Transcript): string[] => {
        const userTurns = transcript.turns.filter((t) => t.role === 'user').length;
        return [...(DEMO_GUIDED_REPLIES[Math.min(userTurns, DEMO_GUIDED_REPLIES.length - 1)] ?? [])];
      },
    },
    nextAssistantReply: () => client.complete(),
    extractRequirements: (transcript) => conversation.extract(transcript),
    generate: (requirements) => recommender.recommend(requirements, provider),
  };
}
