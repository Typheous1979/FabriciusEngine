// Replay fixtures for the keyless browser-acceptance tier (issue #86) — the loader and its schema.
//
// A fixture is TEST EVIDENCE, not product catalog data and not recorded model output: each JSON file
// scripts exactly one deterministic conversational exchange, keyed by the operator's EXACT user
// message. The replay client (replay-llm-client.ts) answers from these and nothing else — no provider,
// no network, no key. Files are deliberately small and reviewable in a PR diff.
//
// Validation is double-walled:
//   1. the envelope is ajv-validated here against REPLAY_SCENARIO_SCHEMA (fail-fast at harness start);
//   2. the `requirements` payload is validated by the REAL product path — the replay hands it to the
//      real LlmConversationModule.extract, which applies applyRequirementsDefaults + the shared ajv
//      Requirements validator exactly as it would for live model output. The loader ALSO pre-validates
//      it so a broken fixture fails the harness with a named file, not a mid-test 422.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Ajv } from 'ajv';
import type { CompletionJudgment } from '../../src/shared/models';
import { isCompletionJudgment } from '../../src/shared/models/completion-judgment';
import { applyRequirementsDefaults, validateRequirements } from '../../src/shared/models';
import type { Requirements } from '../../src/shared/models';

/** One scripted exchange, keyed by the exact user message that triggers it. */
export interface ReplayScenario {
  /** What this fixture proves — for the PR reviewer, echoed in loader errors. */
  description: string;
  /** The EXACT user message (single line, verbatim operator wording) this scenario answers. */
  key: string;
  /** The completion judgment for a transcript ending in `key`. done+sufficient => the server's
   *  authored ready-for-review handoff; the interviewer reply is then never requested. */
  judge: CompletionJudgment;
  /** The interviewer's reply when the judgment does NOT terminate. */
  reply?: string;
  /** Deterministic reply delay in ms — drives the pending/thinking scenario. Applied to the reply only. */
  delayMs?: number;
  /** The reply fails this many times with a provider-style transport error before succeeding —
   *  drives the failed-turn + Retry scenario. Deterministic under the single-worker run order. */
  failuresBeforeSuccess?: number;
  /** The extraction payload for a transcript ending in `key` (partial; the REAL product path applies
   *  defaults and the shared ajv validation). Absent => this scenario never reaches Review. */
  requirements?: Partial<Requirements>;
}

/** The fixture envelope schema — strict: an unknown field in a fixture is an authoring error. */
export const REPLAY_SCENARIO_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['description', 'key', 'judge'],
  properties: {
    description: { type: 'string', minLength: 1 },
    key: { type: 'string', minLength: 1 },
    judge: {
      type: 'object',
      additionalProperties: false,
      required: ['done', 'sufficient'],
      properties: {
        done: { type: 'boolean' },
        sufficient: { type: 'boolean' },
        missing: { type: 'string' },
        // the decision-continuity delta (feat/conversation-efficiency) — same shape as the
        // registered CompletionJudgment schema
        decisions: {
          type: 'array',
          maxItems: 12,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['topic', 'kind', 'detail'],
            properties: {
              topic: { type: 'string', minLength: 1 },
              kind: {
                enum: [
                  'decision',
                  'proposal',
                  'rejection',
                  'constraint',
                  'contradiction',
                  'asked',
                  'unresolved',
                ],
              },
              detail: { type: 'string', minLength: 1 },
            },
          },
        },
      },
    },
    reply: { type: 'string', minLength: 1 },
    delayMs: { type: 'integer', minimum: 0, maximum: 10_000 },
    failuresBeforeSuccess: { type: 'integer', minimum: 0, maximum: 3 },
    requirements: { type: 'object' },
  },
} as const;

export const FIXTURES_DIR = join(import.meta.dirname, '..', 'fixtures');

/**
 * Load and validate every fixture in acceptance/fixtures/. Throws with the offending file named on any
 * schema violation, duplicate key, unusable judgment, or requirements payload the REAL Requirements
 * validator rejects. Deterministic: files are read in sorted order.
 */
export function loadReplayScenarios(dir: string = FIXTURES_DIR): Map<string, ReplayScenario> {
  const ajv = new Ajv({ allErrors: true });
  const validate = ajv.compile(REPLAY_SCENARIO_SCHEMA);
  const byKey = new Map<string, ReplayScenario>();

  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const path = join(dir, file);
    const raw: unknown = JSON.parse(readFileSync(path, 'utf8'));
    if (!validate(raw)) {
      const detail = (validate.errors ?? []).map((e) => `${e.instancePath} ${e.message}`).join('; ');
      throw new Error(`replay fixture ${file}: schema violation — ${detail}`);
    }
    const scenario = raw as unknown as ReplayScenario;
    if (!isCompletionJudgment(scenario.judge)) {
      throw new Error(`replay fixture ${file}: judge is not a CompletionJudgment`);
    }
    const terminates = scenario.judge.done && scenario.judge.sufficient;
    if (!terminates && scenario.reply === undefined) {
      throw new Error(`replay fixture ${file}: a non-terminating judgment requires a reply`);
    }
    if (scenario.requirements !== undefined) {
      const result = validateRequirements(applyRequirementsDefaults(scenario.requirements));
      if (!result.valid) {
        throw new Error(
          `replay fixture ${file}: requirements rejected by the shared validator — ${result.errors.join('; ')}`,
        );
      }
    }
    if (byKey.has(scenario.key)) {
      throw new Error(`replay fixture ${file}: duplicate key ${JSON.stringify(scenario.key)}`);
    }
    byKey.set(scenario.key, scenario);
  }

  if (byKey.size === 0) {
    throw new Error(`no replay fixtures found in ${dir}`);
  }
  return byKey;
}
