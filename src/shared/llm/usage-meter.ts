// UsageMeter (M7 Layer 3) — token/dollar metering for the adversary's attended runs. Greenfield: before
// this, every response.usage from the SDK was discarded. Design constraints (operator-ratified):
//   - Raw tokens are ALWAYS reported beside dollars — a stale price table can never hide volume.
//   - An unknown model books $0 and marks the total estimated:true — degrade visibly, never invent a
//     price. This is the Ollama-readiness behavior: a local model's volume shows up, loudly unpriced.
//   - The budget is a HARD cap: record() throws BudgetExceededError AFTER booking the crossing call
//     (a pre-call check cannot know a call's cost; the report must never understate the spend).
// The meter is passive observation — attach it to AnthropicLlmClient via the optional `meter` option;
// production paths without a meter are byte-identical in behavior.

/** One SDK call's usage, as reported by the API. */
export interface UsageRecord {
  model: string;
  inputTokens: number;
  outputTokens: number;
}

/** An aggregated view. `estimated` is true when ANY unpriced volume contributed — usd is then a floor. */
export interface UsageSlice {
  inputTokens: number;
  outputTokens: number;
  usd: number;
  estimated: boolean;
}

/** Per-model aggregate; `priced` is false when the model has no entry in PRICE_PER_MTOK. */
export interface ModelUsage {
  inputTokens: number;
  outputTokens: number;
  usd: number;
  priced: boolean;
}

/**
 * USD per million tokens — small, MAINTAINED table (verify figures against current pricing when models
 * are added or repriced). An id absent here is never guessed at: its volume books $0 + estimated:true.
 */
export const PRICE_PER_MTOK: Record<string, { inputUsd: number; outputUsd: number }> = {
  'claude-haiku-4-5-20251001': { inputUsd: 1, outputUsd: 5 },
  'claude-sonnet-4-6': { inputUsd: 3, outputUsd: 15 },
  'claude-opus-4-8': { inputUsd: 5, outputUsd: 25 },
};

/** The hard cap fired. The crossing call's usage is already booked when this is thrown. */
export class BudgetExceededError extends Error {
  constructor(
    readonly spentUsd: number,
    readonly budgetUsd: number,
  ) {
    super(
      `Budget exceeded: $${spentUsd.toFixed(4)} spent against the $${budgetUsd.toFixed(2)} hard cap — stopping.`,
    );
    this.name = 'BudgetExceededError';
  }
}

interface Bucket {
  inputTokens: number;
  outputTokens: number;
  usd: number;
  unpriced: boolean;
}

function emptyBucket(): Bucket {
  return { inputTokens: 0, outputTokens: 0, usd: 0, unpriced: false };
}

function toSlice(b: Bucket): UsageSlice {
  return { inputTokens: b.inputTokens, outputTokens: b.outputTokens, usd: b.usd, estimated: b.unpriced };
}

export class UsageMeter {
  private readonly budgetUsd?: number;
  private readonly grand: Bucket = emptyBucket();
  private readonly byModel = new Map<string, Bucket>();
  private readonly byConversation = new Map<string, Bucket>();
  private currentConversation?: string;

  constructor(options: { budgetUsd?: number } = {}) {
    this.budgetUsd = options.budgetUsd;
  }

  /** Start attributing subsequent records to this conversation label (grand total unaffected). */
  beginConversation(label: string): void {
    this.currentConversation = label;
    if (!this.byConversation.has(label)) {
      this.byConversation.set(label, emptyBucket());
    }
  }

  /**
   * Book one call's usage. Throws BudgetExceededError when the priced total crosses the cap — AFTER
   * booking, so the spend that crossed is in the report.
   */
  record(u: UsageRecord): void {
    const price = PRICE_PER_MTOK[u.model];
    const usd = price ? (u.inputTokens / 1e6) * price.inputUsd + (u.outputTokens / 1e6) * price.outputUsd : 0;

    const targets: Bucket[] = [this.grand, this.modelBucket(u.model)];
    if (this.currentConversation !== undefined) {
      targets.push(this.byConversation.get(this.currentConversation) as Bucket);
    }
    for (const b of targets) {
      b.inputTokens += u.inputTokens;
      b.outputTokens += u.outputTokens;
      b.usd += usd;
      if (!price) b.unpriced = true;
    }

    if (this.budgetUsd !== undefined && this.grand.usd > this.budgetUsd) {
      throw new BudgetExceededError(this.grand.usd, this.budgetUsd);
    }
  }

  grandTotal(): UsageSlice {
    return toSlice(this.grand);
  }

  conversationTotal(label: string): UsageSlice | undefined {
    const b = this.byConversation.get(label);
    return b ? toSlice(b) : undefined;
  }

  perModel(): Record<string, ModelUsage> {
    const out: Record<string, ModelUsage> = {};
    for (const [model, b] of this.byModel) {
      out[model] = {
        inputTokens: b.inputTokens,
        outputTokens: b.outputTokens,
        usd: b.usd,
        priced: PRICE_PER_MTOK[model] !== undefined,
      };
    }
    return out;
  }

  /** True while the priced spend has not crossed the cap (always true with no cap set). */
  withinBudget(): boolean {
    return this.budgetUsd === undefined || this.grand.usd <= this.budgetUsd;
  }

  /** Dollars left under the cap (floored at 0); undefined when no cap is set. */
  remainingUsd(): number | undefined {
    return this.budgetUsd === undefined ? undefined : Math.max(0, this.budgetUsd - this.grand.usd);
  }

  private modelBucket(model: string): Bucket {
    let b = this.byModel.get(model);
    if (!b) {
      b = emptyBucket();
      this.byModel.set(model, b);
    }
    return b;
  }
}
