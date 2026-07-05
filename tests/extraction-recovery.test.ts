// #47 — extraction-failure recovery, module tier. A schema-invalid extraction was CORRECT rejection
// (the ajv honesty layer worked); the defect was the session dying around it. These lock the module's
// half: ONE automatic retry on enum-violation at /functions/N with corrective guidance that names EVERY
// violating value and routes the unrepresentable part to notes — NEVER a similar-looking stand-in tag
// (the substitution class is worse than an omission) — and a typed, recoverable error otherwise. The
// session loop's half (transcript survives, the interview continues) is tests/interview-session.test.ts.
// ChatApp inherits this retry for free: it calls the same extract() (the layering payoff).

import { describe, it, expect } from 'vitest';
import {
  LlmConversationModule,
  buildExtractionPrompt,
  ExtractionValidationError,
  type Transcript,
} from '../src/modules/conversation/conversation-module';
import { MockLlmClient } from '../src/shared/llm/mock-llm-client';
import {
  applyRequirementsDefaults,
  validateRequirements,
  DEFAULT_IO,
  type Requirements,
} from '../src/shared/models';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { renderArtifactText } from '../src/presentation/render-text';
import { UNACCOUNTED_IO_HEADING } from '../src/presentation/honesty';
import { generateDesign, recoveryMessage } from '../src/cli/interview-session';

// The exact sentence the operator locked as the honesty constraint — asserted VERBATIM below.
const NOTES_NOT_SUBSTITUTE = 'do not pick a similar-looking tag as a stand-in; record it verbatim in notes.';

const transcript: Transcript = {
  turns: [
    { role: 'user', content: 'A robot arm: three DC motors through two L298N drivers, plus a joystick.' },
    { role: 'assistant', content: 'Got it — three DC motors on L298N drivers with joystick control.' },
  ],
};

/** A structured extraction that is valid after defaults (the shape a successful retry returns). */
const VALID: Partial<Requirements> = {
  projectType: 'robotics',
  mcu: { family: 'esp32' },
  supply: { railVolts: 3.3, source: 'usb' },
  functions: ['potentiometer'],
  notes: '3x DC motor + 2x L298N driver requested; no tag exists for them.',
};

/** An extraction with ONE invented tag (the crash-run shape: the model had no tag for the drivers). */
const INVALID_ONE = {
  projectType: 'robotics',
  mcu: { family: 'esp32' },
  supply: { railVolts: 3.3, source: 'usb' },
  functions: ['potentiometer', 'motor-driver'],
};

/** TWO invented tags — the corrective guidance must name BOTH (operator condition: every violating value). */
const INVALID_TWO = {
  projectType: 'robotics',
  mcu: { family: 'esp32' },
  supply: { railVolts: 3.3, source: 'usb' },
  functions: ['dc-motor', 'potentiometer', 'motor-driver'],
};

describe('the enum-failure detection contract with ajv (the retry trigger)', () => {
  it('an invented tag yields EXACTLY the /functions/N enum message the retry keys on', () => {
    const req = applyRequirementsDefaults({ functions: ['motor-driver'] } as unknown as Partial<Requirements>);
    const result = validateRequirements(req);
    expect(result.valid).toBe(false);
    // The retry's regex contract: if an ajv upgrade rewords this, THIS test goes red — never a silently
    // dead retry.
    expect(result.errors).toContain('/functions/0 must be equal to one of the allowed values');
  });
});

describe('buildExtractionPrompt — the corrective guidance block', () => {
  it('names EVERY violating value and carries the notes-not-substitute instruction VERBATIM', () => {
    const prompt = buildExtractionPrompt(transcript, ['motor-driver', 'dc-motor']);
    expect(prompt).toContain('functions[] contained "motor-driver"');
    expect(prompt).toContain('functions[] contained "dc-motor"');
    expect(prompt).toContain(NOTES_NOT_SUBSTITUTE);
    // the block sits ABOVE the conversation body (guidance, not dialogue)
    expect(prompt.indexOf(NOTES_NOT_SUBSTITUTE)).toBeLessThan(prompt.indexOf('Conversation:'));
  });

  it('without violating values the prompt has NO correction block (base shape unchanged)', () => {
    expect(buildExtractionPrompt(transcript)).not.toContain('Correction');
    expect(buildExtractionPrompt(transcript, [])).not.toContain('Correction');
  });
});

describe('LlmConversationModule.extract — one automatic retry on enum-violation', () => {
  it('retries ONCE with the corrective guidance; a valid second attempt proceeds normally', async () => {
    const mock = new MockLlmClient({ structuredSequence: [INVALID_ONE, VALID] });
    const req = await new LlmConversationModule(mock).extract(transcript);
    expect(req).toEqual(applyRequirementsDefaults(VALID));
    expect(mock.extractPrompts).toHaveLength(2);
    expect(mock.extractPrompts[0]).not.toContain('Correction');
    expect(mock.extractPrompts[1]).toContain('"motor-driver"');
    expect(mock.extractPrompts[1]).toContain(NOTES_NOT_SUBSTITUTE);
  });

  it('names EVERY violating value in the retry prompt when ajv reports multiple enum failures', async () => {
    const mock = new MockLlmClient({ structuredSequence: [INVALID_TWO, VALID] });
    await new LlmConversationModule(mock).extract(transcript);
    expect(mock.extractPrompts[1]).toContain('"dc-motor"');
    expect(mock.extractPrompts[1]).toContain('"motor-driver"');
  });

  it('a second failure lands on the recoverable path: the typed error, exactly 2 calls, never a loop', async () => {
    const mock = new MockLlmClient({ structuredSequence: [INVALID_ONE, INVALID_ONE] });
    const err = await new LlmConversationModule(mock).extract(transcript).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ExtractionValidationError);
    expect((err as ExtractionValidationError).invalidTags).toContain('motor-driver');
    expect((err as ExtractionValidationError).message).toMatch(/validation/);
    expect(mock.extractPrompts).toHaveLength(2);
  });

  it('does NOT retry on non-enum failure classes (no generic retry that could mask schema drift)', async () => {
    const mock = new MockLlmClient({ structuredSequence: [{ projectType: 'nonsense' }] });
    const err = await new LlmConversationModule(mock).extract(transcript).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ExtractionValidationError);
    expect((err as ExtractionValidationError).invalidTags).toEqual([]);
    expect(mock.extractPrompts).toHaveLength(1); // straight to the recoverable path
  });
});

// Defense-in-depth (operator condition 5): the retry routes unrepresentable parts to NOTES, whose io
// counts remain — the #42 Part 2a audit must PROVABLY catch that shape downstream. Motors dropped to
// notes with pwmOut/digitalOut declared -> the "Declared connections nothing in this list uses:" lines
// render. Notes-routing is invisible to coverage (known, accepted) but NOT to the io backstop.
describe('#47 × #42 — a notes-routed retry result is caught by the unaccounted-io backstop', () => {
  it('motors in notes + their pwmOut/digitalOut counts -> the audit lines render in the artifact', async () => {
    const retried: Partial<Requirements> = {
      projectType: 'robotics',
      mcu: { family: 'esp32' },
      supply: { railVolts: 3.3, source: 'usb' },
      functions: [],
      io: { ...DEFAULT_IO, pwmOut: 3, digitalOut: 4 },
      notes: '3x DC motor + 2x L298N driver requested; recorded here verbatim — no tag exists for them.',
    };
    const mock = new MockLlmClient({ structuredSequence: [INVALID_ONE, retried] });
    const req = await new LlmConversationModule(mock).extract(transcript);
    const result = await new TrivialRecommender().recommend(req, new FixtureComponentSearchProvider());

    expect(result.unaccountedIo.map((u) => u.field)).toEqual(expect.arrayContaining(['digitalOut', 'pwmOut']));
    const text = renderArtifactText(result);
    expect(text).toContain(UNACCOUNTED_IO_HEADING);
    expect(text).toContain('3 PWM outputs (from the conversation)');
    expect(text).toContain('4 digital outputs (from the conversation)');
  });
});

describe('generateDesign — the recoverable generation seam the CLI uses', () => {
  const deps = (mock: MockLlmClient) => ({
    conversation: new LlmConversationModule(mock),
    recommender: new TrivialRecommender(),
    provider: new FixtureComponentSearchProvider(),
  });

  it('failure: plain-language message (names the value, no stack trace), transcript untouched', async () => {
    const mock = new MockLlmClient({ structuredSequence: [INVALID_ONE, INVALID_ONE] });
    const snapshot = JSON.parse(JSON.stringify(transcript)) as Transcript;
    const printed: string[] = [];

    const outcome = await generateDesign(deps(mock), transcript, (l) => printed.push(l));

    expect(outcome.ok).toBe(false);
    const message = outcome.ok ? '' : outcome.message;
    expect(message).toContain('"motor-driver"');
    expect(message).toContain('Nothing is lost');
    expect(message).toContain('/done');
    expect(message).toContain('/quit');
    expect(message).not.toContain('    at '); // no stack frames
    expect(message).not.toContain('ExtractionValidationError'); // no error-class jargon
    expect(transcript).toEqual(snapshot); // the loop state survives the failure
  });

  it('the SAME transcript object then succeeds against a valid extraction (recover-then-retry)', async () => {
    const mock = new MockLlmClient({ structured: VALID });
    const printed: string[] = [];

    const outcome = await generateDesign(deps(mock), transcript, (l) => printed.push(l));

    expect(outcome.ok).toBe(true);
    const text = printed.join('\n');
    expect(text).toContain('── Extracted Requirements ──');
    expect(text).toContain('"projectType"');
    expect(text).toContain('── Suggested design ──');
  });

  it('recoveryMessage: a non-extraction error gets the generic wording (still transcript-safe, three paths)', () => {
    const message = recoveryMessage(new Error('boom'));
    expect(message).toContain('Nothing is lost');
    expect(message).toContain('/done');
    expect(message).toContain('/quit');
    expect(message).not.toContain('boom'); // plain language, never internals
  });
});

describe('MockLlmClient — additive sequence behavior (existing single-structured config untouched)', () => {
  it('consumes the sequence in order, then falls back to `structured`', async () => {
    const mock = new MockLlmClient({ structured: 'fallback', structuredSequence: ['a', 'b'] });
    expect(await mock.extractStructured('p1', 'S')).toBe('a');
    expect(await mock.extractStructured('p2', 'S')).toBe('b');
    expect(await mock.extractStructured('p3', 'S')).toBe('fallback');
    expect(mock.extractPrompts).toEqual(['p1', 'p2', 'p3']);
  });
});
