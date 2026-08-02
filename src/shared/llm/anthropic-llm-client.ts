// AnthropicLlmClient — the real LlmClient backend (Inc 2 of the CLI conversation interface). Implements
// the two LlmClient methods against Anthropic's Messages API (@anthropic-ai/sdk). No conversation logic
// and no CLI loop live here — that is Inc 3; this is purely the client + its test.
//
// Anti-drift (the load-bearing guarantee): extractStructured resolves a schema NAME to the EXACT same
// schema object the ajv validator compiles (src/shared/models), via the registry below — referential
// identity, not a hand-copied duplicate. The forced-tool input_schema and the ajv validator therefore
// cannot diverge. Validation itself is NOT done here: the raw extraction is a Partial<Requirements>, and
// the Requirements schema marks every field required, so validation must run AFTER
// applyRequirementsDefaults — which is the conversation module's job (LlmConversationModule.extract).
// This client's only structural guarantee is that the model emitted a tool_use block at all (it throws
// otherwise); a schema violation surfaces downstream in ajv. Neither path yields a silently-wrong object.
//
// The request shape is deliberately MINIMAL (model + max_tokens + messages, plus tools/tool_choice for
// extraction) — no temperature/top_p (400 on Opus 4.8), no thinking/effort (effort 400s on Haiku 4.5) —
// so the same code runs unchanged on the default Haiku 4.5 and on Opus 4.8 via the ANTHROPIC_MODEL env.

import Anthropic from '@anthropic-ai/sdk';
import type { ChatTurn, LlmClient } from './llm-client';
import type { UsageMeter } from './usage-meter';
import { requirementsSchema, completionJudgmentSchema, adversaryVerdictSchema, triageVerdictSchema } from '../models';

/** schema NAME -> the single-source schema object (the very object ajv compiles in shared/models). */
export const SCHEMA_BY_NAME: Record<string, object> = {
  Requirements: requirementsSchema,
  // #39: the INTERNAL per-turn completion+sufficiency judgment result — not part of the Requirements
  // contract and not ajv-validated (the forced-tool schema constrains the model; judgeCompletion narrows).
  CompletionJudgment: completionJudgmentSchema,
  // M7 Layer 3: the adversary judge's verdict — internal like CompletionJudgment (narrowed, never ajv'd).
  AdversaryVerdict: adversaryVerdictSchema,
  // M7 Layer 4: the verifier pass's triage bucket — same internal doctrine.
  TriageVerdict: triageVerdictSchema,
};

/** Resolve a schema name to its single-source object. Throws on an unknown name — never a guessed schema. */
export function resolveSchema(name: string): object {
  const schema = SCHEMA_BY_NAME[name];
  if (schema === undefined) {
    throw new Error(`AnthropicLlmClient: no schema registered for "${name}"`);
  }
  return schema;
}

const DEFAULT_MODEL = 'claude-haiku-4-5-20251001'; // Haiku 4.5; override with ANTHROPIC_MODEL (e.g. claude-opus-4-8)
const DEFAULT_MAX_TOKENS = 4096;

export interface AnthropicLlmClientOptions {
  /** API key; defaults to process.env.ANTHROPIC_API_KEY. Never hardcode or log it. */
  apiKey?: string;
  /** Model id; defaults to process.env.ANTHROPIC_MODEL ?? Haiku 4.5. */
  model?: string;
  /** Output ceiling per call; bounded interviewer turns + a single extraction fit well under the default. */
  maxTokens?: number;
  /** Injectable client for network-free unit tests; when set, the API key is not read. */
  client?: Anthropic;
  /** M7 Layer 3: optional usage metering — every call books its message.usage (previously discarded).
   * Observation-only, EXCEPT that a meter with a hard budget throws BudgetExceededError past the cap.
   * Absent (all production paths today): behavior is byte-identical. */
  meter?: UsageMeter;
}

export class AnthropicLlmClient implements LlmClient {
  /** The resolved model id (public so callers/tests can confirm which model is in use). */
  readonly model: string;
  private readonly client: Anthropic;
  private readonly maxTokens: number;
  private readonly meter?: UsageMeter;

  constructor(options: AnthropicLlmClientOptions = {}) {
    this.model = options.model ?? process.env.ANTHROPIC_MODEL ?? DEFAULT_MODEL;
    this.maxTokens = options.maxTokens ?? DEFAULT_MAX_TOKENS;
    this.meter = options.meter;
    if (options.client) {
      this.client = options.client;
    } else {
      const apiKey = options.apiKey ?? process.env.ANTHROPIC_API_KEY;
      if (!apiKey) {
        throw new Error(
          'AnthropicLlmClient: ANTHROPIC_API_KEY is not set — provide it via the environment (never hardcode it).',
        );
      }
      this.client = new Anthropic({ apiKey });
    }
  }

  /**
   * Structured conversation (the prompt-scaffolding fix): `system` rides the API's system field and
   * every transcript turn is its own role-typed message — no folded role labels, no trailing
   * "Write the assistant's next message:" scaffold anywhere in the request. The API requires the
   * first message to be a USER turn; when the transcript is empty or opens with the assistant (our
   * interviews do — the assistant greets first), a neutral request-side cue is prepended. That cue
   * exists ONLY in the request: it is never committed to a transcript and never rendered.
   */
  async chat(system: string, turns: ChatTurn[]): Promise<string> {
    const messages: Anthropic.MessageParam[] = turns.map((t) => ({ role: t.role, content: t.content }));
    if (messages.length === 0 || messages[0].role !== 'user') {
      messages.unshift({ role: 'user', content: '(The interview is just beginning — write your opening message.)' });
    }
    const message = await this.client.messages.create({
      model: this.model,
      max_tokens: this.maxTokens,
      system,
      messages,
    });
    this.book(message);
    if (message.stop_reason === 'refusal') {
      throw new Error('AnthropicLlmClient.chat: the model declined (stop_reason "refusal").');
    }
    return message.content
      .filter((block): block is Anthropic.TextBlock => block.type === 'text')
      .map((block) => block.text)
      .join('');
  }

  /** Free-form completion — the reasoning medium (used by Inc 3's interviewer). */
  async complete(prompt: string): Promise<string> {
    const message = await this.client.messages.create({
      model: this.model,
      max_tokens: this.maxTokens,
      messages: [{ role: 'user', content: prompt }],
    });
    this.book(message);
    if (message.stop_reason === 'refusal') {
      throw new Error('AnthropicLlmClient.complete: the model declined (stop_reason "refusal").');
    }
    return message.content
      .filter((block): block is Anthropic.TextBlock => block.type === 'text')
      .map((block) => block.text)
      .join('');
  }

  /**
   * Forced tool-use that constrains the model to emit the named schema, returning the raw structured
   * object. Throws if the model returns no tool_use block (a text-only/refused response is an error,
   * never a silent empty object). Schema validation is owned by the caller (post-defaults ajv).
   */
  async extractStructured<T>(prompt: string, schemaName: string): Promise<T> {
    const schema = resolveSchema(schemaName);
    const toolName = `extract_${schemaName.toLowerCase()}`;
    const message = await this.client.messages.create({
      model: this.model,
      max_tokens: this.maxTokens,
      tools: [
        {
          name: toolName,
          description: `Return the ${schemaName} object for this design conversation, conforming to the input schema.`,
          input_schema: schema as Anthropic.Tool.InputSchema,
        },
      ],
      tool_choice: { type: 'tool', name: toolName },
      messages: [{ role: 'user', content: prompt }],
    });
    this.book(message);
    const toolUse = message.content.find(
      (block): block is Anthropic.ToolUseBlock => block.type === 'tool_use',
    );
    if (!toolUse) {
      throw new Error(
        `AnthropicLlmClient.extractStructured: model returned no tool_use block for schema "${schemaName}".`,
      );
    }
    return toolUse.input as T;
  }

  /** Book the call's usage into the meter (M7 Layer 3). May throw BudgetExceededError at the hard cap —
   *  AFTER the SDK reported the usage, so the crossing spend is always in the books. */
  private book(message: Anthropic.Message): void {
    this.meter?.record({
      model: this.model,
      inputTokens: message.usage.input_tokens,
      outputTokens: message.usage.output_tokens,
    });
  }
}
