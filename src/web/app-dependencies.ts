// The web runtime dependency boundary (Phase 1 UX Foundation). Screens, the shell, and app-state
// consume ONLY this interface (type-level): the deterministic offline demo runtime implements it today
// (src/web/demo/), and a future server-backed runtime replaces it here WITHOUT changing screens or
// presentation models. Enforced mechanically by tests/web-boundaries-guard.test.ts — bounded areas may
// not import the scripted LLM, the fixture provider, or a recommender implementation directly.

import type { Transcript } from '../modules/conversation/conversation-module';
import type { Requirements } from '../shared/models/requirements';
import type { RecommendationResult } from '../modules/recommend/recommender';

export interface WebAppDependencies {
  /** The interviewer seam: the assistant's next conversational reply for the transcript so far. */
  nextAssistantReply(transcript: Transcript): Promise<string>;

  /** The extraction seam: transcript → validated Requirements (the conversation module contract). */
  extractRequirements(transcript: Transcript): Promise<Requirements>;

  /** The generation seam: reviewed Requirements → the recommender's full result. */
  generate(requirements: Requirements): Promise<RecommendationResult>;
}
