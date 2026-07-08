// #50 — count attribution across tags sharing an io field. The verified mechanism: BOM quantity is
// io-field-driven (requestedCount = max(1, io[FUNCTION_IO_FIELD[fn]])), so distinct part-requests merged
// into one tag's field silently multiply that tag's part (the door-alarm shape: 2 door sensors + 1
// button -> digitalIn:3 + functions:['button'] -> a silent 3-pushbutton BOM, io-audit correctly silent).
// The fix (operator-approved, both layers): `functionCounts` — the extraction's per-tag attribution —
// caps quantity, and detectCoverage() surfaces the remainder honestly ("N declared; M attributed — R
// unattributed"). ABSENT functionCounts = the legacy behavior byte-for-byte (the eval-compat keystone,
// deliberately pinned below and retired live by the extraction guidance).

import { describe, it, expect } from 'vitest';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { buildExtractionPrompt } from '../src/modules/conversation/conversation-module';
import { renderArtifactText } from '../src/presentation/render-text';
import { UNACCOUNTED_IO_HEADING } from '../src/presentation/honesty';
import {
  applyRequirementsDefaults,
  validateRequirements,
  DEFAULT_IO,
  type Requirements,
} from '../src/shared/models';

const recommender = new TrivialRecommender();
const provider = new FixtureComponentSearchProvider();

// The exact conv-6 shape (operator's acceptance criterion): 2 door sensors + 1 button, merged by
// extraction into digitalIn:3 with only the button representable as a tag.
const DOOR_ALARM: Partial<Requirements> = {
  mcu: { family: 'atmega328-arduino' },
  functions: ['button'],
  functionCounts: { button: 1 },
  io: { ...DEFAULT_IO, digitalIn: 3 },
};

describe('#50 — the door-alarm shape must NEVER yield a silent 3-pushbutton BOM', () => {
  it('functionCounts caps the quantity AND the remainder is surfaced honestly', async () => {
    const result = await recommender.recommend(applyRequirementsDefaults(DOOR_ALARM), provider);

    const buttons = result.bom.lines.find((l) => l.role === 'pushbutton');
    expect(buttons?.quantity).toBe(1); // one button was attributed -> one pushbutton, not three
    const remainder = result.unaccountedIo.find((u) => u.field === 'digitalIn');
    expect(remainder).toBeDefined();
    expect(remainder!.reason).toContain('3 declared; 1 attributed — 2 unattributed'); // the ratified wording
    // and the render carries it under the existing unaccounted-io heading
    const text = renderArtifactText(result);
    expect(text).toContain(UNACCOUNTED_IO_HEADING);
    expect(text).toContain('2 unattributed');
  });

  it('genuine multiplicity is untouched: 4 buttons attributed -> 4 pushbuttons, no remainder (the conv-2 shape)', async () => {
    const req = applyRequirementsDefaults({
      mcu: { family: 'atmega328-arduino' },
      functions: ['button'],
      functionCounts: { button: 4 },
      io: { ...DEFAULT_IO, digitalIn: 4 },
    });
    const result = await recommender.recommend(req, provider);
    expect(result.bom.lines.find((l) => l.role === 'pushbutton')?.quantity).toBe(4);
    expect(result.unaccountedIo.find((u) => u.field === 'digitalIn')).toBeUndefined();
  });

  it('LEGACY PIN (the eval-compat contract): absent functionCounts keeps the io-driven quantity, silent', async () => {
    // Deliberately pinned: this is the byte-compat arm that keeps the 9 operator-authored eval scenarios
    // identical. Live conversations retire it via the extraction guidance (functionCounts is filled).
    const req = applyRequirementsDefaults({
      mcu: { family: 'atmega328-arduino' },
      functions: ['button'],
      io: { ...DEFAULT_IO, digitalIn: 3 },
    });
    const result = await recommender.recommend(req, provider);
    expect(result.bom.lines.find((l) => l.role === 'pushbutton')?.quantity).toBe(3);
    expect(result.unaccountedIo.find((u) => u.field === 'digitalIn')).toBeUndefined();
  });

  it('the remainder is SELECTION-INDEPENDENT (the A1 cross-path lock extends to attribution)', async () => {
    const withMcu = await recommender.recommend(applyRequirementsDefaults(DOOR_ALARM), provider);
    const without = await recommender.recommend(
      applyRequirementsDefaults({ ...DOOR_ALARM, mcu: { family: 'none' } }),
      provider,
    );
    expect(without.unaccountedIo).toEqual(withMcu.unaccountedIo);
    expect(without.coverage).toEqual(withMcu.coverage);
  });

  it('a folded field never double-surfaces: the unfulfilled tag keeps its fold, no remainder line', async () => {
    // potentiometer is mapped-but-partless: its coverage line folds analogIn (the documented fold path).
    const req = applyRequirementsDefaults({
      mcu: { family: 'esp32' },
      functions: ['potentiometer'],
      functionCounts: { potentiometer: 1 },
      io: { ...DEFAULT_IO, analogIn: 3 },
    });
    const result = await recommender.recommend(req, provider);
    expect(result.coverage.some((c) => c.request === 'potentiometer (function)')).toBe(true);
    expect(result.unaccountedIo.find((u) => u.field === 'analogIn')).toBeUndefined();
  });
});

describe('#50 — schema and defaults carry functionCounts', () => {
  it('functionCounts survives defaults and validates', () => {
    const req = applyRequirementsDefaults({ functions: ['button'], functionCounts: { button: 2 } });
    expect(req.functionCounts).toEqual({ button: 2 });
    expect(validateRequirements(req).valid).toBe(true);
  });

  it('rejects an off-enum key and a zero count (the attribution is enum-keyed, ≥1)', () => {
    const bad1 = applyRequirementsDefaults({});
    (bad1 as unknown as Record<string, unknown>).functionCounts = { 'not-a-tag': 1 };
    expect(validateRequirements(bad1).valid).toBe(false);
    const bad2 = applyRequirementsDefaults({ functions: ['button'] });
    (bad2 as unknown as Record<string, unknown>).functionCounts = { button: 0 };
    expect(validateRequirements(bad2).valid).toBe(false);
  });
});

describe('#50 — the extraction guidance (the ergonomics layer; the check above is the guarantee)', () => {
  it('teaches distinct-tags-per-part-request: never a stand-in tag; unrepresentable parts go to notes', () => {
    const prompt = buildExtractionPrompt({ turns: [{ role: 'user', content: 'a door alarm' }] });
    // Increment D (intent-preserving, operator-ratified): the never-a-stand-in examples must name
    // STILL-TAGLESS parts. 'a reed switch is NOT a button' / 'a GPS module is NOT a distance sensor'
    // retired when #46 gave both real tags; the shape of the rule is unchanged.
    expect(prompt).toContain('a keypad is NOT a button'); // the adversary-found flattening class, named
    expect(prompt).toContain('a microphone is NOT a speaker');
    expect(prompt).not.toContain('a reed switch is NOT a button'); // retired — reed-switch IS a tag now
    expect(prompt).not.toContain('a GPS module is NOT a distance sensor'); // retired — gps IS a tag now
    expect(prompt).toContain('a manual power switch is NOT a relay'); // byte-unchanged, as ratified
    expect(prompt).toContain('put NO tag for it');
    expect(prompt).not.toContain('still choose the nearest honest tag'); // the old flattening instruction is GONE
  });

  it('teaches functionCounts with the never-merge rule', () => {
    const prompt = buildExtractionPrompt({ turns: [] });
    expect(prompt).toContain('functionCounts');
    expect(prompt).toContain('must never merge into one tag');
  });
});
