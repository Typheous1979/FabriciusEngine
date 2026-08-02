// UI copy for the web shell (Phase 1 UX repair) — interface wording only. Domain honesty wording
// stays single-sourced in src/presentation/honesty.ts and arrives through the presentation model;
// nothing here restates it. This module names product-truth copy: what the runtime IS, why an input
// was rejected, and why generation is blocked. Plain verbs, sentence case, no filler.

export const OFFLINE_DEMO_BANNER_PREFIX = 'Offline demonstration — ';

export const OFFLINE_DEMO_EXPLANATION =
  'This demonstrates the product flow using a fixed scenario. It does not interpret arbitrary projects yet.';

/** The rejection template (exact operator-specified wording once composed with the scenario name). */
export const OFFLINE_DEMO_REJECTION_TEMPLATE =
  'This offline demonstration cannot interpret a different project. Use the guided {scenario} scenario to review the current product flow.';

export function offlineDemoRejection(scenarioName: string): string {
  return OFFLINE_DEMO_REJECTION_TEMPLATE.replace('{scenario}', scenarioName);
}

export const NOT_MY_PROJECT_ACTION = 'This is not my project';

export const BLOCK_REASON_CONTRADICTED =
  'Generation is blocked: you said this is not your project. Resolve the interpretation in the conversation first.';

export const BLOCK_REASON_UNRESOLVED_PREFIX =
  'Generation is blocked: unresolved power or controller information — ';

export const BLOCK_REASON_RUNTIME_FAILURE_PREFIX = 'Generation is blocked: the runtime reported a failure — ';

// ---- local-live runtime (the local runtime bridge) --------------------------------------------------

export const LIVE_BANNER_PREFIX = 'Local live engine — model ';

export const LIVE_EXPLANATION =
  'This runs the real engine on your machine through a local API server. Your provider key stays on the server and never reaches this page.';

/**
 * The ONE full no-key explanation. It belongs to the runtime BANNER — the place that describes what the
 * runtime is — and is never repeated below the controls. (Operator no-key review finding: the same
 * paragraph appeared twice, which reads as two different problems.)
 */
export const LIVE_NO_KEY_NOTICE =
  'The local server has no provider key configured, so it cannot hold a conversation. Stop it, set ANTHROPIC_API_KEY in your environment, and run npm run web:live again.';

/**
 * The concise reason rendered BESIDE the disabled controls. It answers only "why can't I press this?";
 * the banner already carries the fix. A disabled control with no visible reason is a dead end, and a
 * control that stays enabled for work that cannot happen is worse — it is a promise the runtime cannot
 * keep.
 */
export const LIVE_NO_KEY_CONTROL_REASON =
  'Live conversation unavailable until the server has an API key.';

/** Shown when the browser cannot reach the local API server AT ALL (startup or mid-conversation). */
export const LIVE_SERVER_UNAVAILABLE_NOTICE =
  'The local API server is not responding. Start it with npm run web:live. This page will not fall back to the offline demonstration — it would tell you nothing true about your project.';

export const LIVE_STARTUP_HEADING = 'Local live engine unavailable';

export const RETRY_ACTION = 'Try again';

// ---- pending turns (local-live optimistic UX) -------------------------------------------------------

/** Provider-neutral. Never names a vendor, never implies progress percentage or an estimate. */
export const PENDING_THINKING_STATUS = 'Fabricius is thinking…';

export const PENDING_RETRY_ACTION = 'Retry';

/**
 * Novice-readable copy for each error code in the shared vocabulary. The screen shows THIS sentence as
 * the headline and the server's authored detail beneath it — never a provider payload, never a stack.
 * A failure is always stated as a failure: no surface may claim extraction or generation succeeded.
 */
export const FAILURE_HEADLINE: Record<string, string> = {
  'no-api-key': 'No provider key is configured on the local server.',
  'provider-unavailable': 'The local server could not reach the model provider.',
  'model-output-invalid': 'The model returned something the engine could not use.',
  'extraction-invalid': 'Your conversation could not be turned into a requirements list.',
  'recommendation-failed': 'The design could not be generated.',
  'bad-request': 'The local server rejected that request.',
  'generation-blocked': 'Generation is blocked until the requirements are resolved.',
  'too-large': 'That input is too large for the local server.',
  'too-many-turns': 'This conversation is too long for the local server.',
  'server-unavailable': 'The local API server is not responding.',
};

/** The standing reassurance attached to every recoverable failure — the transcript is never discarded. */
export const FAILURE_TRANSCRIPT_PRESERVED =
  'Your conversation is still here. Nothing was sent to the design step.';

export function failureHeadline(code: string): string {
  return FAILURE_HEADLINE[code] ?? 'The local runtime reported a failure.';
}
