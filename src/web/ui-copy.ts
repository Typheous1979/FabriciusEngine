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
