// On-disk shapes for the human-authored oracle DATA (read from the write-locked `evals/`). The loop
// never writes these into `evals/`; it may only draft them into `eval-proposals/` (increment 9), and
// the runner reads source-of-truth ONLY from `evals/`.

import type { Requirements } from '../../shared/models/requirements';
import type { JudgeAssertion } from '../judge/judge-client';

export interface Scenario {
  id: string;
  archetype: string;
  requirements: Requirements;
  smoke?: boolean; // included in the per-push smoke subset; if no scenario is flagged, smoke runs all
}

export interface Rubric {
  scenarioId: string;
  assertions: JudgeAssertion[]; // each MUST carry a citationRef (enforced by the loader)
}
