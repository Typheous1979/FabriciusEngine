// The adversary DEADLOCK class, made deterministic (operator correction after run
// 2026-08-03T21-37-48-679Z conv 1 turn-capped): the interviewer had made an exact board identity a
// prerequisite for continuing and re-demanded a product link/photo across eight turns, so the
// conversation never reached Requirements Review.
//
// Red-first proof of the correction:
//   - topic status is a deterministic five-state rule (never a turn counter);
//   - a bare non-answer ("I don't know", "you pick") closes an ASKED topic as
//     unresolved-after-answer — recorded honestly, never asked again;
//   - a reply requesting a link/photo/screenshot/product page is corrupted output, fail-closed;
//   - an unknown exact board never blocks interview completion, but DOES block generation with
//     conversation-resolvable ownership and a "give manufacturer and model" remediation;
//   - a later volunteered exact part resolves the gap;
//   - every earlier protection (acceptance, reaffirmation, refusal, contradiction, placeholder)
//     is unchanged.

import { describe, it, expect } from 'vitest';
import {
  topicStatus,
  isTopicExhausted,
  resolveNonAnswers,
  resolveAffirmations,
  resolveReaffirmations,
  mergeDecisions,
  activeContradictions,
  renderDecisionLedger,
  NON_ANSWER_RE,
} from '../src/modules/conversation/decision-ledger';
import {
  containsInaccessibleEvidenceRequest,
  containsPlaceholderLeak,
  buildInterviewerSystem,
} from '../src/modules/conversation/interviewer';
import { buildCompletionJudgmentPrompt, READY_FOR_REVIEW_MESSAGE } from '../src/modules/conversation/completion-judgment';
import { handleTurn, type ApiDeps } from '../src/api/handlers';
import { initialContinuationState, type ContinuationState } from '../src/api/contract';
import { assessGenerationEligibility } from '../src/application/generation-eligibility';
import { requirementsReviewModel } from '../src/presentation/presentation-model';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { applyRequirementsDefaults } from '../src/shared/models';
import type { CompletionJudgment } from '../src/shared/models';
import type { DecisionRecord } from '../src/shared/models/conversation-decisions';

const rec = (topic: string, kind: DecisionRecord['kind'], detail: string): DecisionRecord => ({
  topic,
  kind,
  detail,
});

// ---- 1. the deterministic topic-status rule --------------------------------------------------------

describe('topicStatus — the five states, derived from the ledger (never a turn counter)', () => {
  it('reports each state and its precedence', () => {
    expect(topicStatus([], 'exact board')).toBe('unasked');
    expect(topicStatus([rec('exact board', 'asked', 'which exact board?')], 'exact board')).toBe('asked-once');
    expect(topicStatus([rec('exact board', 'unresolved', 'does not know')], 'exact board')).toBe(
      'unresolved-after-answer',
    );
    expect(topicStatus([rec('exact board', 'decision', 'ESP32-WROOM-32')], 'exact board')).toBe('resolved');
    expect(topicStatus([rec('display', 'rejection', 'OLED')], 'display')).toBe('rejected');
    // a resolution outranks an earlier unresolved answer on the same topic
    const later = mergeDecisions(
      [rec('exact board', 'unresolved', 'does not know')],
      [rec('exact board', 'decision', 'ESP32-WROOM-32')],
    );
    expect(topicStatus(later, 'exact board')).toBe('resolved');
  });

  it('exhausted topics are everything except unasked/asked-once', () => {
    expect(isTopicExhausted([], 'exact board')).toBe(false);
    expect(isTopicExhausted([rec('exact board', 'asked', 'q')], 'exact board')).toBe(false);
    for (const kind of ['unresolved', 'decision', 'constraint', 'rejection'] as const) {
      expect(isTopicExhausted([rec('exact board', kind, 'x')], 'exact board')).toBe(true);
    }
  });
});

// ---- 2. ask-once closure: the non-answer -----------------------------------------------------------

describe('resolveNonAnswers — a bare non-answer closes the asked topic as unresolved', () => {
  const asked = [rec('exact board', 'asked', 'which exact ESP32 board or module?')];

  for (const phrase of [
    "I don't know",
    'I dont know.',
    'Not sure',
    'No idea',
    'You pick',
    'your call',
    "I haven't bought one yet",
  ]) {
    it(`"${phrase}" marks it unresolved-after-answer, never asked again`, () => {
      const resolved = resolveNonAnswers(asked, phrase);
      expect(topicStatus(resolved, 'exact board')).toBe('unresolved-after-answer');
      expect(isTopicExhausted(resolved, 'exact board')).toBe(true);
      expect(resolved[0].detail).toMatch(/does not know|unresolved/i);
    });
  }

  it('a substantive answer is NOT a bare non-answer (it carries new information)', () => {
    expect(resolveNonAnswers(asked, "I don't know if four AAs is enough for it")).toEqual(asked);
    expect(NON_ANSWER_RE.test("I don't know if four AAs is enough")).toBe(false);
    expect(resolveNonAnswers(asked, "It's an ESP32-WROOM-32")).toEqual(asked);
  });

  it('is a no-op when nothing was asked', () => {
    expect(resolveNonAnswers([], "I don't know")).toEqual([]);
  });
});

// ---- 3. inaccessible-evidence requests are corrupted output ----------------------------------------

describe('containsInaccessibleEvidenceRequest — the deadlock phrasing is fail-closed', () => {
  const LIVE_DEADLOCK_REPLIES = [
    'Once you have the exact board, come back and tell me the product name or a link, and I will verify it.',
    'When you order it, grab the exact product link or take a screenshot of the product page so I can verify the charging specs.',
    'Then snap a photo of the board documentation and send that over so I can verify the charging circuit.',
    'Can you paste me the product page URL?',
    'Send me a picture of the packaging.',
  ];
  for (const reply of LIVE_DEADLOCK_REPLIES) {
    it(`rejects: ${reply.slice(0, 52)}…`, () => {
      expect(containsInaccessibleEvidenceRequest(reply)).toBe(true);
    });
  }

  const ALLOWED = [
    "I've recorded that the exact board is unknown. I can continue, but Fabricius will not verify the power connection until the manufacturer and model are known.",
    'Which exact ESP32 board or module are you using?',
    'The datasheet says VDD accepts at most 3.6 V, so this needs checking.',
    'When it arrives you can check the label yourself to confirm the model.',
  ];
  for (const reply of ALLOWED) {
    it(`allows: ${reply.slice(0, 52)}…`, () => {
      expect(containsInaccessibleEvidenceRequest(reply)).toBe(false);
    });
  }
});

// ---- 4. handleTurn: the deadlock cannot happen -----------------------------------------------------

function deps(judgment: CompletionJudgment, reply: string): ApiDeps {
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

const stateWith = (content: string, decisions: DecisionRecord[]): { state: ContinuationState } => ({
  state: {
    ...initialContinuationState(),
    transcript: { turns: [{ role: 'user', content }] },
    decisions,
  },
});

describe('handleTurn — the exact adversary deadlock class', () => {
  it('a reply demanding a product link is rejected as corrupted model output', async () => {
    const result = await handleTurn(
      deps(
        { done: false, sufficient: false },
        'Come back and tell me the product name or a link so I can verify the charging specs.',
      ),
      stateWith('I have not ordered it yet', [rec('exact board', 'asked', 'which exact board?')]),
    );
    expect(result.status).toBe(502);
    expect((result.body as { error: { code: string } }).error.code).toBe('model-output-invalid');
  });

  it('"I don\'t know" records the gap and the interview can STILL finish', async () => {
    const result = await handleTurn(
      deps({ done: true, sufficient: true }, 'unused'),
      stateWith("I don't know", [rec('exact board', 'asked', 'which exact ESP32 board or module?')]),
    );
    const body = result.body as { reply: string; state: ContinuationState };
    expect(body.reply).toBe(READY_FOR_REVIEW_MESSAGE);
    expect(body.state.readyForReview).toBe(true);
    expect(topicStatus(body.state.decisions ?? [], 'exact board')).toBe('unresolved-after-answer');
  });

  it('a later volunteered exact part resolves the prior unresolved gap', async () => {
    const result = await handleTurn(
      deps(
        { done: true, sufficient: true, decisions: [rec('exact board', 'decision', 'ESP32-WROOM-32')] },
        'unused',
      ),
      stateWith("Actually it's an ESP32-WROOM-32", [
        rec('exact board', 'unresolved', 'does not know; recorded as unresolved'),
      ]),
    );
    const body = result.body as { state: ContinuationState };
    expect(topicStatus(body.state.decisions ?? [], 'exact board')).toBe('resolved');
  });

  it('the earlier protections are untouched: acceptance, reaffirmation, contradiction, placeholder', () => {
    // acceptance
    expect(
      resolveAffirmations([rec('display', 'proposal', '16x2 LCD')], 'sounds good')[0].kind,
    ).toBe('decision');
    // reaffirmation
    const reaff = resolveReaffirmations(
      mergeDecisions([rec('display', 'decision', '16x2 LCD display')], [
        rec('display', 'contradiction', 'LCD vs OLED'),
      ]),
      'Actually use an LCD instead of the OLED.',
    );
    expect(activeContradictions(reaff)).toEqual([]);
    // a genuine contradiction still stands
    expect(
      activeContradictions([rec('power source', 'contradiction', 'battery and USB-only')]),
    ).toHaveLength(1);
    // placeholder guard
    expect(containsPlaceholderLeak('use the <UNKNOWN> board')).toBe(true);
  });
});

// ---- 5. conversation completeness vs catalog verification ------------------------------------------

describe('an unknown exact board blocks GENERATION, never interview completion', () => {
  // The EXACT live shape (adversary conv 1): a board the person named but that resolves to nothing
  // in the catalog — its input limits therefore cannot be checked at all.
  const unknownBoard = () =>
    applyRequirementsDefaults({
      projectType: 'other',
      mcu: { family: 'other', part: 'Arduino MKR Zero' },
      supply: {
        railVolts: 3.3,
        source: 'battery',
        sourceVolts: { chemistry: 'li-ion', cellCount: 1, minVolts: 3.0, maxVolts: 4.2 },
        transitions: [{ toVolts: 3.3, via: 'board-intrinsic', inputPath: 'VDD' }],
      },
      io: { digitalIn: 0, digitalOut: 1, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 },
      functions: ['display-led'],
    });

  it('review names the missing exact part, conversation-resolvable, with the right remediation', async () => {
    const eligibility = await assessGenerationEligibility(unknownBoard(), new FixtureComponentSearchProvider());
    const blocker = eligibility.blockers.find((b) => b.code === 'board-identity-unknown');
    expect(blocker).toBeDefined();
    expect(blocker?.ownership).toBe('conversation-resolvable');
    expect(blocker?.message).toMatch(/the exact board is not known/i);
    expect(blocker?.remediation).toMatch(/manufacturer and model/i);
    expect(eligibility.eligible).toBe(false);
  });

  it('the review model surfaces it as an unresolved item with its remediation', () => {
    const model = requirementsReviewModel(unknownBoard(), {
      yourWords: [],
      extraUnresolvedItems: [
        {
          code: 'board-identity-unknown',
          ownership: 'conversation-resolvable',
          message: 'the claimed onboard conversion cannot be verified — the exact board is not known',
          remediation: 'Return to the conversation and give the board\'s manufacturer and model/part number.',
        },
      ],
    });
    expect(model.blocking).toBe(true);
    expect(model.unresolved.join(' ')).toMatch(/exact board is not known/i);
    expect(model.unresolvedItems.map((i) => i.remediation).join(' ')).toMatch(/manufacturer and model/i);
  });

  it('a RESOLVED board with no modeled path stays catalog-resolvable (ownership never mislabeled)', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'other',
      mcu: { family: 'atmega328-arduino', part: 'ARDUINO-UNO-R3' },
      supply: {
        railVolts: 5,
        source: 'battery',
        sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.2 },
        transitions: [{ toVolts: 5, via: 'board-intrinsic', inputPath: 'VIN' }],
      },
      io: { digitalIn: 0, digitalOut: 1, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 },
      functions: ['display-led'],
    });
    const eligibility = await assessGenerationEligibility(req, new FixtureComponentSearchProvider());
    const blocker = eligibility.blockers.find((b) => b.code === 'board-power-path-unmodeled');
    expect(blocker?.ownership).toBe('catalog-resolvable');
  });
});

// ---- 6. prompt locks -------------------------------------------------------------------------------

describe('prompt locks — ask once, carry the gap, never request unusable evidence', () => {
  const system = buildInterviewerSystem('web');

  it('teaches ask-once + carry-the-gap with the operator wording', () => {
    expect(system).toMatch(/AT MOST ONCE/);
    expect(system).toMatch(/I've recorded that the exact board is unknown/);
    expect(system).toMatch(/will not verify the power connection until the manufacturer and model are known/);
    expect(system).toMatch(/never make it a condition for continuing/i);
  });

  it('forbids every inaccessible-evidence request and the promise to inspect one', () => {
    expect(system).toMatch(/never ask the person to send, share, paste, upload, or photograph/i);
    expect(system).toMatch(/product links, store pages, datasheet URLs, photos, screenshots/i);
    expect(system).toMatch(/cannot open a link or look at an image/i);
    expect(system).toMatch(/never promise to verify a board, circuit, or product from material you cannot read/i);
  });

  it('separates interview completeness from catalog proof, and keeps moving', () => {
    expect(system).toMatch(/NEVER blocks finishing the interview/i);
    expect(system).toMatch(/Catalog proof is not your job/i);
    expect(system).toMatch(/ask the next highest-value UNRESOLVED question/i);
  });

  it('the judge prompt reports asked/unresolved and never withholds sufficiency for missing evidence', () => {
    const prompt = buildCompletionJudgmentPrompt({ turns: [] });
    expect(prompt).toMatch(/"asked"/);
    expect(prompt).toMatch(/"unresolved"/);
    expect(prompt).toMatch(/never withhold sufficiency waiting for evidence the person cannot provide/i);
  });

  it('the ledger renders the unresolved state with its never-ask-again semantics', () => {
    const text = renderDecisionLedger([rec('exact board', 'unresolved', 'does not know')]);
    expect(text).toMatch(/UNRESOLVED after answering — NEVER ask again/);
    expect(text).toMatch(/does not block finishing/i);
  });
});
