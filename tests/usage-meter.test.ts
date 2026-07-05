// UsageMeter (M7 Layer 3) — greenfield metering: before this, response.usage was discarded everywhere.
// The contract these lock: raw tokens are ALWAYS reported beside dollars (a stale price table can never
// hide volume); an unknown model degrades VISIBLY — estimated:true at $0, never an invented price (the
// Ollama-readiness behavior, operator-ratified); the budget is a HARD cap — record() throws
// BudgetExceededError after booking the crossing call, so the spend that crossed is in the books.

import { describe, it, expect } from 'vitest';
import { UsageMeter, BudgetExceededError, PRICE_PER_MTOK } from '../src/shared/llm/usage-meter';

const HAIKU = 'claude-haiku-4-5-20251001';

describe('UsageMeter — recording and totals (raw tokens always beside dollars)', () => {
  it('accumulates raw tokens and computes dollars from the price table', () => {
    const meter = new UsageMeter();
    meter.record({ model: HAIKU, inputTokens: 1_000_000, outputTokens: 1_000_000 });

    const grand = meter.grandTotal();
    expect(grand.inputTokens).toBe(1_000_000);
    expect(grand.outputTokens).toBe(1_000_000);
    // Haiku 4.5: $1/MTok in + $5/MTok out
    expect(grand.usd).toBeCloseTo(PRICE_PER_MTOK[HAIKU].inputUsd + PRICE_PER_MTOK[HAIKU].outputUsd, 10);
    expect(grand.estimated).toBe(false);
  });

  it('an UNKNOWN model books $0 with estimated:true — degrade visibly, never invent a price', () => {
    const meter = new UsageMeter();
    meter.record({ model: 'ollama:llama3', inputTokens: 5000, outputTokens: 700 });

    const grand = meter.grandTotal();
    expect(grand.usd).toBe(0); // no invented price
    expect(grand.estimated).toBe(true); // and the dollar figure is loudly marked as a floor
    expect(grand.inputTokens).toBe(5000); // the volume is never hidden
    expect(grand.outputTokens).toBe(700);
  });

  it('a mix of priced and unpriced models prices what it can and stays estimated:true', () => {
    const meter = new UsageMeter();
    meter.record({ model: HAIKU, inputTokens: 2_000_000, outputTokens: 0 });
    meter.record({ model: 'ollama:llama3', inputTokens: 1000, outputTokens: 1000 });

    const grand = meter.grandTotal();
    expect(grand.usd).toBeCloseTo(2 * PRICE_PER_MTOK[HAIKU].inputUsd, 10);
    expect(grand.estimated).toBe(true);
  });

  it('reports per-model totals with the priced flag (the unpriced volume is attributable)', () => {
    const meter = new UsageMeter();
    meter.record({ model: HAIKU, inputTokens: 100, outputTokens: 10 });
    meter.record({ model: HAIKU, inputTokens: 200, outputTokens: 20 });
    meter.record({ model: 'ollama:llama3', inputTokens: 7, outputTokens: 3 });

    const perModel = meter.perModel();
    expect(perModel[HAIKU]).toMatchObject({ inputTokens: 300, outputTokens: 30, priced: true });
    expect(perModel['ollama:llama3']).toMatchObject({ inputTokens: 7, outputTokens: 3, priced: false });
  });
});

describe('UsageMeter — per-conversation buckets', () => {
  it('attributes usage to the active conversation; the grand total spans all of them', () => {
    const meter = new UsageMeter();
    meter.beginConversation('conv-1');
    meter.record({ model: HAIKU, inputTokens: 100, outputTokens: 10 });
    meter.beginConversation('conv-2');
    meter.record({ model: HAIKU, inputTokens: 200, outputTokens: 20 });
    meter.record({ model: HAIKU, inputTokens: 50, outputTokens: 5 });

    expect(meter.conversationTotal('conv-1')?.inputTokens).toBe(100);
    expect(meter.conversationTotal('conv-2')?.inputTokens).toBe(250);
    expect(meter.conversationTotal('conv-3')).toBeUndefined();
    expect(meter.grandTotal().inputTokens).toBe(350);
  });

  it('usage recorded before any beginConversation still lands in the grand total', () => {
    const meter = new UsageMeter();
    meter.record({ model: HAIKU, inputTokens: 42, outputTokens: 1 });
    expect(meter.grandTotal().inputTokens).toBe(42);
  });
});

describe('UsageMeter — the hard budget cap', () => {
  it('record() throws BudgetExceededError AFTER booking the crossing call', () => {
    // 1M input + 1M output Haiku = $6 — crosses a $2 cap in one call.
    const meter = new UsageMeter({ budgetUsd: 2 });
    expect(() => meter.record({ model: HAIKU, inputTokens: 1_000_000, outputTokens: 1_000_000 })).toThrow(
      BudgetExceededError,
    );
    // the crossing call's usage is IN THE BOOKS — the report never understates the spend
    expect(meter.grandTotal().inputTokens).toBe(1_000_000);
    expect(meter.grandTotal().usd).toBeGreaterThan(2);
  });

  it('stays silent under the cap and exposes withinBudget()/remainingUsd()', () => {
    const meter = new UsageMeter({ budgetUsd: 2 });
    meter.record({ model: HAIKU, inputTokens: 100_000, outputTokens: 10_000 }); // $0.15
    expect(meter.withinBudget()).toBe(true);
    expect(meter.remainingUsd()).toBeCloseTo(2 - 0.15, 10);

    const uncapped = new UsageMeter();
    expect(uncapped.withinBudget()).toBe(true); // no cap -> always within
    expect(uncapped.remainingUsd()).toBeUndefined();
  });

  it('unpriced volume cannot trip the dollar cap (it books $0) — the blindness is visible, not silent', () => {
    const meter = new UsageMeter({ budgetUsd: 0.01 });
    expect(() =>
      meter.record({ model: 'ollama:llama3', inputTokens: 9_000_000, outputTokens: 9_000_000 }),
    ).not.toThrow();
    expect(meter.grandTotal().estimated).toBe(true); // ...but the report says so, loudly
  });

  it('the error names the spend and the cap (attended-run diagnosability)', () => {
    const meter = new UsageMeter({ budgetUsd: 1 });
    try {
      meter.record({ model: HAIKU, inputTokens: 2_000_000, outputTokens: 0 });
      expect.unreachable('record() must throw past the cap');
    } catch (err) {
      expect(err).toBeInstanceOf(BudgetExceededError);
      const e = err as BudgetExceededError;
      expect(e.spentUsd).toBeGreaterThan(1);
      expect(e.budgetUsd).toBe(1);
      expect(e.message).toMatch(/budget/i);
    }
  });
});
