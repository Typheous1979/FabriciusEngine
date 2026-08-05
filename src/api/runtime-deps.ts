// The ONE place the local API server touches a credential. It reads ANTHROPIC_API_KEY, decides whether
// a provider can be constructed, and hands the handlers a plain seam object. Nothing downstream — not
// handlers.ts, not server.ts, and certainly not the browser — can see the key.
//
// Startup posture (deliberate): the server MUST start without a key. A missing credential is a runtime
// CAPABILITY fact the operator deserves to see honestly on the screen (`keyConfigured: false`), not a
// crash at boot that leaves them guessing. The AnthropicLlmClient — which throws when constructed
// keyless — is therefore constructed ONLY inside the key-present branch, and the LLM-backed endpoints
// answer `no-api-key` when the session seam is absent.
//
// The stack below is wired EXACTLY as src/cli/interview.ts wires it: the same classes, one shared
// client, the same model resolution. The server is not a second implementation of the product.

import process from 'node:process';
import { AnthropicLlmClient } from '../shared/llm/anthropic-llm-client';
import { LlmConversationModule } from '../modules/conversation/conversation-module';
import { ConversationStateMachine } from '../modules/conversation/conversation-state-machine';
import { Interviewer } from '../modules/conversation/interviewer';
import { TrivialRecommender } from '../modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../modules/search/fixture-provider';
import { assessGenerationEligibility } from '../application/generation-eligibility';
import { assessPreflight } from '../application/preflight';
import type { ApiDeps } from './handlers';

/** The model reported by /api/capabilities when no client exists to ask. Mirrors the client's default. */
const DEFAULT_MODEL = 'claude-haiku-4-5-20251001';

export interface BuildOptions {
  /** Injected for tests; defaults to process.env. The value is read, never logged or echoed. */
  env?: NodeJS.ProcessEnv;
}

export function buildApiDeps(opts: BuildOptions = {}): ApiDeps {
  const env = opts.env ?? process.env;
  const apiKey = env.ANTHROPIC_API_KEY;
  const model = env.ANTHROPIC_MODEL ?? DEFAULT_MODEL;

  if (apiKey === undefined || apiKey === '') {
    // No provider is constructed at all — there is nothing to leak and nothing to throw.
    return { model, keyConfigured: false };
  }

  const client = new AnthropicLlmClient({ apiKey, model });
  const conversation = new LlmConversationModule(client);
  // The WEB variant (blocker 1): identical guidance, but the completion handoff teaches the Review
  // requirements ACTION — never "generate it" / "/done", which are CLI affordances a browser lacks.
  const interviewer = new Interviewer(client, 'web');
  const stateMachine = new ConversationStateMachine(client);
  const recommender = new TrivialRecommender();
  const provider = new FixtureComponentSearchProvider();

  return {
    model: client.model,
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
