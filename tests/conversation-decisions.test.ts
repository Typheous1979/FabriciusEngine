// Conversation efficiency (feat/conversation-efficiency; #71/#72 adjacent) — the structured
// decision-continuity machinery, red-first:
//   - DecisionRecord: the smallest browser-carried, contract-validated representation of accepted
//     decisions, pending proposals, rejections, binding constraints/refusals, and contradictions;
//   - deterministic merge (corrections supersede; proposals never override the person; rejections
//     retire proposals; a decision resolves a same-topic contradiction);
//   - deterministic affirmation resolution ("yes"/"sounds good"/"use your recommendation" accepts
//     the most recent pending proposal — no LLM in the loop);
//   - the contradiction gate: an active contradiction BLOCKS ready-for-review deterministically;
//   - placeholder scrub: literal <UNKNOWN>/UNKNOWN/N/A/TBD never survive extraction as part names,
//     notes, or values unless the person literally typed that text;
//   - the reply guard: a bracketed placeholder in a model reply is corrupted output, fail-closed;
//   - prompt locks: the interviewer receives the rendered ledger + the efficiency rules; the
//     extraction prompt receives the accepted state as BINDING and bans placeholder emission.

import { describe, it, expect } from 'vitest';
import {
  DECISION_KINDS,
  isDecisionRecord,
  sanitizeDecisionRecords,
  type DecisionRecord,
} from '../src/shared/models/conversation-decisions';
import {
  mergeDecisions,
  resolveAffirmations,
  activeContradictions,
  renderDecisionLedger,
  AFFIRMATION_RE,
} from '../src/modules/conversation/decision-ledger';
import {
  buildInterviewerSystem,
  containsPlaceholderLeak,
} from '../src/modules/conversation/interviewer';
import { buildExtractionPrompt, scrubPlaceholders } from '../src/modules/conversation/conversation-module';
import { isCompletionJudgment, completionJudgmentSchema } from '../src/shared/models/completion-judgment';
import { validateContinuationState, initialContinuationState } from '../src/api/contract';
import { handleTurn } from '../src/api/handlers';
import { READY_FOR_REVIEW_MESSAGE } from '../src/modules/conversation/completion-judgment';
import type { ApiDeps } from '../src/api/handlers';
import type { CompletionJudgment } from '../src/shared/models';

const rec = (topic: string, kind: DecisionRecord['kind'], detail: string): DecisionRecord => ({
  topic,
  kind,
  detail,
});

// ---- 1. the record + merge rules -------------------------------------------------------------------

describe('DecisionRecord — the smallest carried representation', () => {
  it('narrows records and rejects malformed shapes', () => {
    expect(isDecisionRecord(rec('display', 'decision', 'OLED'))).toBe(true);
    expect(isDecisionRecord({ topic: 'x', kind: 'guess', detail: 'y' })).toBe(false);
    expect(isDecisionRecord({ topic: 'x', kind: 'decision' })).toBe(false);
    expect(DECISION_KINDS).toContain('constraint');
    expect(DECISION_KINDS).toContain('contradiction');
  });
});

describe('mergeDecisions — corrections supersede, proposals never override the person', () => {
  it('a new decision on the same topic REPLACES the prior decision (correction supersedes)', () => {
    const merged = mergeDecisions(
      [rec('display', 'decision', 'LCD display')],
      [rec('display', 'decision', 'OLED display')],
    );
    expect(merged).toHaveLength(1);
    expect(merged[0].detail).toBe('OLED display');
  });

  it('a proposal NEVER replaces an existing decision or constraint on the same topic', () => {
    const overDecision = mergeDecisions(
      [rec('display', 'decision', 'OLED display')],
      [rec('display', 'proposal', 'LCD display')],
    );
    expect(overDecision).toEqual([rec('display', 'decision', 'OLED display')]);
    const overConstraint = mergeDecisions(
      [rec('regulator', 'constraint', 'do not use a regulator')],
      [rec('regulator', 'proposal', 'add a TSR 1-2433 regulator')],
    );
    expect(overConstraint).toEqual([rec('regulator', 'constraint', 'do not use a regulator')]);
  });

  it('a rejection retires the same-topic proposal and is remembered', () => {
    const merged = mergeDecisions(
      [rec('display', 'proposal', 'LCD display')],
      [rec('display', 'rejection', 'LCD display')],
    );
    expect(merged.some((d) => d.kind === 'proposal')).toBe(false);
    expect(merged.some((d) => d.kind === 'rejection')).toBe(true);
  });

  it('a decision resolves a same-topic contradiction; the contradiction is active until then', () => {
    const contradicted = mergeDecisions(
      [],
      [rec('power source', 'contradiction', 'battery and USB-only both requested')],
    );
    expect(activeContradictions(contradicted)).toHaveLength(1);
    const resolved = mergeDecisions(contradicted, [rec('power source', 'decision', 'USB power')]);
    expect(activeContradictions(resolved)).toHaveLength(0);
    expect(resolved.some((d) => d.kind === 'decision' && d.detail === 'USB power')).toBe(true);
  });

  it('an explicit user decision supersedes an earlier explicit constraint on the same topic', () => {
    // "Actually use USB power" after "battery only" — the person's own correction wins
    const merged = mergeDecisions(
      [rec('power source', 'constraint', 'battery only')],
      [rec('power source', 'decision', 'USB power')],
    );
    expect(merged).toEqual([rec('power source', 'decision', 'USB power')]);
  });
});

// ---- 2. deterministic affirmation resolution -------------------------------------------------------

describe('resolveAffirmations — bare agreement accepts the most recent pending proposal', () => {
  const pending = [
    rec('mcu', 'decision', 'ESP32-WROOM-32'),
    rec('display', 'proposal', '0.96-inch OLED display'),
  ];

  for (const phrase of ['yes', 'Sounds good.', 'that works', 'Use your recommendation', 'ok', 'sure']) {
    it(`"${phrase}" promotes the pending proposal to a decision`, () => {
      const resolved = resolveAffirmations(pending, phrase);
      const display = resolved.find((d) => d.topic === 'display');
      expect(display?.kind).toBe('decision');
      expect(display?.detail).toBe('0.96-inch OLED display');
    });
  }

  it('promotes only the MOST RECENT proposal when several are pending', () => {
    const two = [...pending, rec('sensor', 'proposal', 'BME280 over I2C')];
    const resolved = resolveAffirmations(two, 'sounds good');
    expect(resolved.find((d) => d.topic === 'sensor')?.kind).toBe('decision');
    expect(resolved.find((d) => d.topic === 'display')?.kind).toBe('proposal');
  });

  it('a substantive message is NOT an affirmation and changes nothing', () => {
    expect(resolveAffirmations(pending, 'yes but make it battery powered')).toEqual(pending);
    expect(resolveAffirmations(pending, 'what about an LCD instead?')).toEqual(pending);
    expect(AFFIRMATION_RE.test('yes but')).toBe(false);
  });

  it('is a no-op with no pending proposal', () => {
    const none = [rec('mcu', 'decision', 'ESP32-WROOM-32')];
    expect(resolveAffirmations(none, 'sounds good')).toEqual(none);
  });
});

// ---- 3. the judgment schema carries the delta ------------------------------------------------------

describe('CompletionJudgment — the per-turn decision delta', () => {
  it('accepts a judgment with a decisions delta and stays back-compatible without one', () => {
    expect(isCompletionJudgment({ done: false, sufficient: false })).toBe(true);
    expect(
      isCompletionJudgment({
        done: false,
        sufficient: false,
        decisions: [rec('display', 'proposal', 'OLED')],
      }),
    ).toBe(true);
    const schema = JSON.stringify(completionJudgmentSchema);
    expect(schema).toContain('decisions');
    expect(schema).toContain('contradiction');
  });

  it('drops a malformed decisions field rather than failing the judgment', () => {
    const j = { done: true, sufficient: true, decisions: [{ topic: 'x', kind: 'guess', detail: 1 }] };
    expect(isCompletionJudgment(j)).toBe(true);
    // sanitization drops the malformed entries; the judgment itself stays usable
    expect(sanitizeDecisionRecords((j as unknown as CompletionJudgment).decisions)).toEqual([]);
  });
});

// ---- 4. the carried state is contract-validated ----------------------------------------------------

describe('ContinuationState.decisions — browser-carried, server-validated', () => {
  it('round-trips a valid decisions array and defaults absent to undefined-safe', () => {
    const state = { ...initialContinuationState(), decisions: [rec('display', 'decision', 'OLED')] };
    const validated = validateContinuationState(JSON.parse(JSON.stringify(state)));
    expect(validated.ok).toBe(true);
    if (validated.ok) expect(validated.value.decisions).toEqual([rec('display', 'decision', 'OLED')]);
    const legacy = validateContinuationState(JSON.parse(JSON.stringify(initialContinuationState())));
    expect(legacy.ok).toBe(true);
  });

  it('the contract accepts EVERY shared kind (lockstep with DECISION_KINDS)', () => {
    for (const kind of DECISION_KINDS) {
      const state = { ...initialContinuationState(), decisions: [rec('topic', kind, 'detail')] };
      const validated = validateContinuationState(JSON.parse(JSON.stringify(state)));
      expect(validated.ok, `contract must accept kind "${kind}"`).toBe(true);
    }
  });

  it('rejects malformed decision records with bad-request', () => {
    const state = { ...initialContinuationState(), decisions: [{ topic: 'x', kind: 'guess', detail: 'y' }] };
    const validated = validateContinuationState(JSON.parse(JSON.stringify(state)));
    expect(validated.ok).toBe(false);
  });
});

// ---- 5. handleTurn — merge, promotion, and the deterministic contradiction gate --------------------

function stubDeps(judgment: CompletionJudgment, reply = 'What should it do?'): ApiDeps {
  return {
    model: 'stub',
    keyConfigured: true,
    session: {
      nextTurn: () => Promise.resolve(reply),
      judge: () => Promise.resolve(judgment),
      extract: () => Promise.reject(new Error('unused')),
      recommend: () => Promise.reject(new Error('unused')),
      eligibility: () => Promise.reject(new Error('unused')),
    },
  };
}

const stateWith = (turns: { role: 'user' | 'assistant'; content: string }[], decisions?: DecisionRecord[]) => ({
  ...initialContinuationState(),
  transcript: { turns },
  ...(decisions === undefined ? {} : { decisions }),
});

describe('handleTurn — decision continuity end to end', () => {
  it('carries the judge delta into state.decisions', async () => {
    const deps = stubDeps({
      done: false,
      sufficient: false,
      decisions: [rec('display', 'proposal', 'OLED display')],
    });
    const result = await handleTurn(deps, {
      state: stateWith([{ role: 'user', content: 'What display do you suggest?' }]),
    });
    expect(result.status).toBe(200);
    const body = result.body as { state: { decisions?: DecisionRecord[] } };
    expect(body.state.decisions).toEqual([rec('display', 'proposal', 'OLED display')]);
  });

  it('a bare "sounds good" promotes the carried proposal deterministically', async () => {
    const deps = stubDeps({ done: true, sufficient: true });
    const result = await handleTurn(deps, {
      state: stateWith(
        [
          { role: 'user', content: 'What display do you suggest?' },
          { role: 'assistant', content: 'I suggest an OLED — sound good?' },
          { role: 'user', content: 'sounds good' },
        ],
        [rec('display', 'proposal', '0.96-inch OLED display')],
      ),
    });
    const body = result.body as { reply: string; state: { decisions?: DecisionRecord[]; readyForReview: boolean } };
    expect(body.state.decisions).toEqual([rec('display', 'decision', '0.96-inch OLED display')]);
    expect(body.reply).toBe(READY_FOR_REVIEW_MESSAGE);
    expect(body.state.readyForReview).toBe(true);
  });

  it('an ACTIVE contradiction blocks ready-for-review even when the judge terminates', async () => {
    const deps = stubDeps(
      { done: true, sufficient: true },
      'You asked for battery power and USB-only power — which should it be?',
    );
    const result = await handleTurn(deps, {
      state: stateWith(
        [{ role: 'user', content: 'battery powered, but USB only please' }],
        [rec('power source', 'contradiction', 'battery and USB-only both requested')],
      ),
    });
    const body = result.body as { reply: string; state: { readyForReview: boolean } };
    expect(body.reply).not.toBe(READY_FOR_REVIEW_MESSAGE);
    expect(body.reply).toContain('which should it be');
    expect(body.state.readyForReview).toBe(false);
  });

  it('a decision resolving the contradiction lets the SAME judgment terminate', async () => {
    const deps = stubDeps({
      done: true,
      sufficient: true,
      decisions: [rec('power source', 'decision', 'USB power')],
    });
    const result = await handleTurn(deps, {
      state: stateWith(
        [{ role: 'user', content: 'USB only.' }],
        [rec('power source', 'contradiction', 'battery and USB-only both requested')],
      ),
    });
    const body = result.body as { reply: string; state: { readyForReview: boolean } };
    expect(body.reply).toBe(READY_FOR_REVIEW_MESSAGE);
    expect(body.state.readyForReview).toBe(true);
  });

  it('a reply carrying a bracketed placeholder is rejected as corrupted model output', async () => {
    const deps = stubDeps({ done: false, sufficient: false }, 'We will use the <UNKNOWN> sensor for that.');
    const result = await handleTurn(deps, {
      state: stateWith([{ role: 'user', content: 'add a sensor' }]),
    });
    expect(result.status).toBe(502);
    const body = result.body as { ok: false; error: { code: string } };
    expect(body.error.code).toBe('model-output-invalid');
  });
});

// ---- 6. placeholder scrub — extraction can never leak literal placeholders -------------------------

describe('scrubPlaceholders — literal placeholders never survive as names or notes', () => {
  const userText = 'A doorbell chime through some speaker, whatever fits.';

  it('drops placeholder part names across every optional name field', () => {
    const scrubbed = scrubPlaceholders(
      {
        mcu: { family: 'esp32', part: 'TBD' },
        supply: {
          railVolts: 3.3,
          source: 'battery',
          transitions: [{ toVolts: 3.3, via: 'part', part: 'N/A' }],
          sourceHardware: [{ role: 'battery-holder', part: '<UNKNOWN>' }],
        },
        audio: { capability: 'simple-tone', speakerPart: '<UNKNOWN>', amplifierPart: 'UNKNOWN' },
      },
      userText,
    );
    expect(scrubbed.mcu?.part).toBeUndefined();
    expect(scrubbed.supply?.transitions?.[0].part).toBeUndefined();
    expect(scrubbed.supply?.sourceHardware ?? []).toEqual([]);
    expect(scrubbed.audio?.speakerPart).toBeUndefined();
    expect(scrubbed.audio?.amplifierPart).toBeUndefined();
    // the surviving shape is not silently defaulted — the fields are simply absent
    expect(scrubbed.audio?.capability).toBe('simple-tone');
  });

  it('keeps text the person literally supplied as a label', () => {
    const scrubbed = scrubPlaceholders(
      { mcu: { family: 'esp32', part: 'TBD' } },
      'Call the controller TBD for now, that is its project codename.',
    );
    expect(scrubbed.mcu?.part).toBe('TBD');
  });

  it('cleans placeholder tokens out of notes without inventing content', () => {
    const scrubbed = scrubPlaceholders(
      { notes: 'Speaker model <UNKNOWN> to be chosen later.' },
      userText,
    );
    expect(scrubbed.notes).not.toContain('<UNKNOWN>');
    expect(scrubbed.notes).toContain('Speaker model');
    const dropped = scrubPlaceholders({ notes: '<UNKNOWN>' }, userText);
    expect(dropped.notes).toBeUndefined();
  });
});

describe('containsPlaceholderLeak — the reply guard is narrow (bracketed forms only)', () => {
  it('catches bracketed placeholders and leaves ordinary English alone', () => {
    expect(containsPlaceholderLeak('use the <UNKNOWN> part')).toBe(true);
    expect(containsPlaceholderLeak('the [TBD] regulator')).toBe(true);
    expect(containsPlaceholderLeak('<n/a>')).toBe(true);
    expect(containsPlaceholderLeak('that is not applicable here')).toBe(false);
    expect(containsPlaceholderLeak('the unknown quantity is current draw')).toBe(false);
  });
});

// ---- 7. prompt locks — the ledger reaches both prompts with the efficiency rules -------------------

describe('prompt locks — ledger rendering and efficiency rules', () => {
  const ledger = [
    rec('display', 'decision', '0.96-inch OLED display'),
    rec('regulator', 'constraint', 'do not use a regulator'),
    rec('sensor', 'proposal', 'BME280 over I2C'),
    rec('enclosure', 'rejection', '3D-printed case'),
  ];

  it('the interviewer system prompt renders the ledger and the do-not-re-ask rules', () => {
    const system = buildInterviewerSystem('web', undefined, undefined, ledger);
    expect(system).toContain('Conversation ledger');
    expect(system).toContain('0.96-inch OLED display');
    expect(system).toContain('do not use a regulator');
    expect(system).toContain('BME280 over I2C');
    expect(system).toMatch(/never ask again about a decided item/i);
    expect(system).toMatch(/one focused decision/i);
    expect(system).toMatch(/never overrides a required safety clarification/i);
    // without a ledger the rendered block is absent — legacy prompts carry the rules but no state
    expect(buildInterviewerSystem('web')).not.toContain('Ledger semantics');
    expect(system).toContain('Ledger semantics');
  });

  it('renderDecisionLedger states proposal semantics: a bare yes accepts the most recent proposal', () => {
    const text = renderDecisionLedger(ledger);
    expect(text).toMatch(/accepts .*most recent proposal/i);
    expect(text).toMatch(/BINDING/);
  });

  it('the extraction prompt renders accepted state as BINDING and bans placeholder emission', () => {
    const prompt = buildExtractionPrompt({ turns: [] }, undefined, ledger);
    expect(prompt).toContain('Conversation ledger');
    expect(prompt).toContain('0.96-inch OLED display');
    expect(prompt).toMatch(/superseded .*must not appear/i);
    expect(prompt).toMatch(/<UNKNOWN>/);
    expect(prompt).toMatch(/never emit placeholder/i);
    // rejected proposals are extraction context too: rejected ≠ absent
    expect(prompt).toMatch(/rejected/i);
  });
});
