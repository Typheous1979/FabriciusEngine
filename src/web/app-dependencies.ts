// The web runtime dependency boundary (Phase 1 UX Foundation; evolved by the local runtime bridge).
// Screens, the shell, and app-state consume ONLY this interface (type-level). TWO runtimes implement it
// and they are interchangeable at this seam:
//   - offline-demo   (src/web/demo/)   — deterministic, scripted, network-free, key-free;
//   - local-live     (src/web/server/) — the real engine behind the loopback API server.
// Enforced mechanically by tests/web-boundaries-guard.test.ts: bounded areas may not import a provider
// client, a recommender implementation, the CLI, the application seam, or a server module.
//
// RUNTIME CAPABILITY METADATA. The interface must never let a fixed/scripted demo masquerade as general
// free-form AI — the runtime DECLARES what it is and the shell renders that truth. `local-live`
// additionally declares whether a provider key is configured and which model is in use, so a keyless
// server is reported honestly instead of being guessed at or silently downgraded to the demo.
//
// STATE. Every call takes and returns the BROWSER-CARRIED continuation state (contract.ts). There is no
// hidden runtime session: a failed call leaves the browser's transcript untouched, and the operator can
// retry without losing the conversation. Failures reject with RuntimeFailure — never a bare Error.
//
// PRESENTATION MODELS. Both runtimes return the CANONICAL models (RequirementsReviewModel,
// DesignPresentationModel). The browser never reconstructs a domain decision from raw Requirements or a
// raw RecommendationResult: in local-live the server composes them; in the demo the same
// presentation-model functions compose them in-process.

import type { ContinuationState } from '../api/contract';
import type { Requirements } from '../shared/models/requirements';
import type {
  RequirementsReviewModel,
  DesignPresentationModel,
} from '../presentation/presentation-model';

export interface RuntimeCapabilities {
  /** What this runtime actually is — rendered truthfully, never implied away, never silently swapped. */
  mode: 'offline-demo' | 'local-live';
  /** The fixed scenario's name (offline-demo), e.g. "Bike GPS Tracker". */
  scenarioName?: string;
  /** One-sentence description of the fixed scenario (offline-demo). */
  scenarioDescription?: string;
  /** Whether arbitrary free-form projects are supported. False => only guided choices are accepted. */
  supportsFreeForm: boolean;
  /** Guided response choices appropriate to the scenario for the NEXT user turn (offline-demo). */
  guidedReplies?(turns: ContinuationState['transcript']['turns']): string[];
  /** local-live: whether the API server has a provider credential. Never the credential itself. */
  keyConfigured?: boolean;
  /** local-live: the model the server will use. Reported for operator transparency. */
  model?: string;
}

export interface TurnResult {
  /** Exactly one assistant reply. */
  reply: string;
  /** The continuation state to carry forward (already includes the assistant turn). */
  state: ContinuationState;
}

export interface ReviewResult {
  requirements: Requirements;
  /** Composed by the runtime — never derived in a screen. */
  review: RequirementsReviewModel;
  state: ContinuationState;
}

export interface WebAppDependencies {
  capabilities: RuntimeCapabilities;

  /** The interviewer seam: ONE assistant reply for the carried conversation, plus the next state. */
  nextAssistantReply(state: ContinuationState): Promise<TurnResult>;

  /** The extraction seam: carried state -> validated Requirements + the canonical review model. */
  extractRequirements(state: ContinuationState): Promise<ReviewResult>;

  /** The generation seam: reviewed Requirements -> the canonical design presentation model. */
  generate(requirements: Requirements, state: ContinuationState): Promise<DesignPresentationModel>;
}
