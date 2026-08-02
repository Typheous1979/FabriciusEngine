// The deterministic offline demo runtime (Phase 1 UX Foundation) — the ONLY place the web wires
// concrete implementations: the scripted DemoLlmClient behind the REAL LlmConversationModule
// (extraction validation exercised for real), the REAL TrivialRecommender, and the fixture catalog.
// Screens/shell/app-state consume the WebAppDependencies interface only (guard-tested); a future
// server-backed runtime replaces this module at the same boundary with zero screen changes.
// Network-free by construction — no key, no live API, ever.

import { LlmConversationModule } from '../../modules/conversation/conversation-module';
import { TrivialRecommender } from '../../modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../../modules/search/fixture-provider';
import type { WebAppDependencies } from '../app-dependencies';
import { DemoLlmClient } from './demo-llm-client';

export function buildDemoWebAppDependencies(): WebAppDependencies {
  const client = new DemoLlmClient();
  const conversation = new LlmConversationModule(client);
  const recommender = new TrivialRecommender();
  const provider = new FixtureComponentSearchProvider();
  return {
    nextAssistantReply: () => client.complete(),
    extractRequirements: (transcript) => conversation.extract(transcript),
    generate: (requirements) => recommender.recommend(requirements, provider),
  };
}
