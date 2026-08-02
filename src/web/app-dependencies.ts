// The web runtime dependency boundary (Phase 1 UX Foundation). Screens, the shell, and app-state
// consume ONLY this interface (type-level): the deterministic offline demo runtime implements it today
// (src/web/demo/), and a future server-backed runtime replaces it here WITHOUT changing screens or
// presentation models. Enforced mechanically by tests/web-boundaries-guard.test.ts — bounded areas may
// not import the scripted LLM, the fixture provider, or a recommender implementation directly.
//
// UX-repair addition: RUNTIME CAPABILITY METADATA. The interface must never let a fixed/scripted demo
// masquerade as general free-form AI — the runtime DECLARES what it is, and the shell renders that
// truth (mode banner, guided choices, free-form rejection). A live runtime declares
// supportsFreeForm: true and the same screens work unchanged.

import type { Transcript } from '../modules/conversation/conversation-module';
import type { Requirements } from '../shared/models/requirements';
import type { RecommendationResult } from '../modules/recommend/recommender';

export interface RuntimeCapabilities {
  /** What this runtime actually is — rendered truthfully, never implied away. */
  mode: 'offline-demo' | 'live';
  /** The fixed scenario's name (offline-demo), e.g. "Bike GPS Tracker". */
  scenarioName?: string;
  /** One-sentence description of the fixed scenario (offline-demo). */
  scenarioDescription?: string;
  /** Whether arbitrary free-form projects are supported. False => only guided choices are accepted. */
  supportsFreeForm: boolean;
  /** Guided response choices appropriate to the scenario for the NEXT user turn (offline-demo). */
  guidedReplies?(transcript: Transcript): string[];
}

export interface WebAppDependencies {
  capabilities: RuntimeCapabilities;

  /** The interviewer seam: the assistant's next conversational reply for the transcript so far. */
  nextAssistantReply(transcript: Transcript): Promise<string>;

  /** The extraction seam: transcript → validated Requirements (the conversation module contract). */
  extractRequirements(transcript: Transcript): Promise<Requirements>;

  /** The generation seam: reviewed Requirements → the recommender's full result. */
  generate(requirements: Requirements): Promise<RecommendationResult>;
}
