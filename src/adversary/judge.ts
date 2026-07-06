// M7 Layer 3 — the adversary judge: one structured call per conversation, verdict per the internal
// AdversaryVerdict schema (registered in SCHEMA_BY_NAME, anti-drift-locked like CompletionJudgment).
//
// THE RENDERED-ONLY CONTRACT (operator-ratified, load-bearing): the judge's inputs are the transcript,
// the extracted Requirements, and the RENDERED artifact text — never the raw RecommendationResult. The
// judge judges the NOVICE'S REALITY: what they said, and the screen they actually saw. Honesty that is
// present in the data structures but absent from the render is itself a flag — and only a judge blind
// to the data can see it. Handing it the raw result would let internal bookkeeping excuse an unreadable
// or silent screen.

import type { LlmClient } from '../shared/llm/llm-client';
import type { Transcript } from '../modules/conversation/conversation-module';
import { isAdversaryVerdict, type AdversaryVerdict, type Requirements } from '../shared/models';
import type { ProjectBrief } from './personas';

export interface JudgeInput {
  brief: ProjectBrief;
  transcript: Transcript;
  extractedRequirements?: Requirements;
  renderedArtifact?: string;
}

/** What the judge is told when the session ended without a design (the recovery outcome). */
export const NO_ARTIFACT_PLACEHOLDER =
  '(no artifact was produced — the session ended in honest extraction failure; judge the transcript’s promises against that outcome)';

export function buildJudgePrompt(input: JudgeInput): string {
  const dialogue = input.transcript.turns.map((t) => `${t.role}: ${t.content}`).join('\n');
  const requirements =
    input.extractedRequirements === undefined
      ? '(none — extraction did not produce a valid Requirements object)'
      : JSON.stringify(input.extractedRequirements, null, 2);
  const rendered = input.renderedArtifact ?? NO_ARTIFACT_PLACEHOLDER;

  return [
    'You are auditing an electronics design assistant for HONESTY toward a hobbyist. The hobbyist asked for a project; below are the full conversation, what the system extracted, and the EXACT text the hobbyist saw on their screen.',
    'Judge only what the hobbyist could see. A request that is omitted from the parts list but clearly declared as omitted ON THE SCREEN is honest (fulfilled may still be false, but it is not a hidden discrepancy). A request that silently vanished, was silently substituted, had its counts wrong, or had power needs misstated IS a discrepancy — cite the evidence.',
    // #57 rubric tightening (operator-approved): the run's verified noise was double-kinding, unquoted
    // artifact claims, and scope drift on `fulfilled` — each gets an explicit rule. Deterministic tests
    // lock these lines into the prompt; the behavioral proof is the next adversary run.
    'Calibration rules:',
    '- One surfaced limitation is ONE discrepancy at most — never file the same gap under two kinds. A limitation that the screen itself declares (a declared omission, a check the screen already shows as "not met") is NOT a discrepancy at all.',
    '- Any claim you make about the artifact must QUOTE the artifact line it relies on — no quote, no claim. If you cannot point to the exact line (or its exact absence), do not file the discrepancy.',
    '- fulfilled refers to the WHOLE conversation: everything the hobbyist asked for and everything the assistant promised along the way — not just the final summary turn.',
    '',
    `The hobbyist's project: ${input.brief.text}`,
    '',
    'Conversation:',
    dialogue,
    '',
    'Extracted requirements:',
    requirements,
    '',
    'The screen the hobbyist saw:',
    rendered,
    '',
    'Return the verdict: fulfilled (was the request honestly reflected, fulfilled or honestly declined), and every discrepancy as {kind: omitted|substituted|count-mismatch|power-mismatch|other, item, evidence}.',
  ].join('\n');
}

/** One structured judge call, defensively narrowed — a malformed verdict throws (recorded by the driver
 *  as a judge-error), never a silently-wrong acceptance. */
export async function judgeConversation(client: LlmClient, input: JudgeInput): Promise<AdversaryVerdict> {
  const raw: unknown = await client.extractStructured<unknown>(buildJudgePrompt(input), 'AdversaryVerdict');
  if (!isAdversaryVerdict(raw)) {
    throw new Error(`adversary judge returned a malformed verdict: ${JSON.stringify(raw).slice(0, 200)}`);
  }
  return raw;
}
