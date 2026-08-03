// The replay LlmClient — the ONLY faked seam in the acceptance harness. Everything above it is the
// real product: the real Interviewer (web variant), the real completion judgment, the real extraction
// validation, the real recommender/eligibility/presentation, the real API handlers and transport.
//
// It answers exclusively from reviewed fixtures (replay-fixtures.ts), keyed by the LAST user message —
// taken from the structured chat turns, or parsed from the `user:` transcript lines both product
// prompts embed. It constructs no provider SDK, opens no socket, and reads no environment. A scripted
// failure is a plain Error WITHOUT the `AnthropicLlmClient.` prefix, so the real classifier maps it to
// `provider-unavailable` — the safe provider-style failure the retry scenario needs.

import type { ChatTurn, LlmClient } from '../../src/shared/llm/llm-client';
import type { ReplayScenario } from './replay-fixtures';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** The last `user:` line of a role-labelled prompt body (single-line fixture keys by design). */
function lastUserLineOf(prompt: string): string | undefined {
  let last: string | undefined;
  for (const line of prompt.split('\n')) {
    if (line.startsWith('user: ')) last = line.slice('user: '.length);
  }
  return last;
}

export class ReplayLlmClient implements LlmClient {
  /** Scripted-failure countdowns, keyed like the scenarios. Replay bookkeeping, not session state:
   *  the countdown is declared in the fixture (`failuresBeforeSuccess`) and visible in the PR diff. */
  private readonly remainingFailures = new Map<string, number>();

  constructor(private readonly scenarios: Map<string, ReplayScenario>) {}

  private scenarioFor(key: string | undefined, surface: string): ReplayScenario {
    const scenario = key === undefined ? undefined : this.scenarios.get(key);
    if (scenario === undefined) {
      throw new Error(`replay: no fixture scripts the ${surface} for user message ${JSON.stringify(key)}`);
    }
    return scenario;
  }

  /** The interviewer's structured chat path — the reply, with the scripted delay/failure applied. */
  async chat(_system: string, turns: ChatTurn[]): Promise<string> {
    const lastUser = [...turns].reverse().find((t) => t.role === 'user');
    const scenario = this.scenarioFor(lastUser?.content, 'interviewer reply');
    if ((scenario.delayMs ?? 0) > 0) {
      await sleep(scenario.delayMs ?? 0);
    }
    const remaining = this.remainingFailures.get(scenario.key) ?? scenario.failuresBeforeSuccess ?? 0;
    if (remaining > 0) {
      this.remainingFailures.set(scenario.key, remaining - 1);
      throw new Error('replay: scripted provider transport failure');
    }
    if (scenario.reply === undefined) {
      throw new Error(`replay: fixture ${JSON.stringify(scenario.key)} scripts no interviewer reply`);
    }
    return scenario.reply;
  }

  /** Unused: the real Interviewer prefers chat() whenever it exists. Kept as a loud failure. */
  complete(_prompt: string): Promise<string> {
    return Promise.reject(new Error('replay: complete() is not scripted — the chat path is'));
  }

  /** Judgment + extraction, dispatched on the REAL schema names the product modules pass. */
  extractStructured<T>(prompt: string, schemaName: string): Promise<T> {
    const scenario = this.scenarioFor(lastUserLineOf(prompt), `${schemaName} extraction`);
    if (schemaName === 'CompletionJudgment') {
      return Promise.resolve(scenario.judge as T);
    }
    if (schemaName === 'Requirements') {
      if (scenario.requirements === undefined) {
        throw new Error(`replay: fixture ${JSON.stringify(scenario.key)} scripts no requirements payload`);
      }
      return Promise.resolve(scenario.requirements as T);
    }
    return Promise.reject(new Error(`replay: unknown structured schema ${JSON.stringify(schemaName)}`));
  }
}
