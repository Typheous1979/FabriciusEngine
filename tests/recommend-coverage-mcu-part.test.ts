// M7 Layer 1 Part A (#52) — the mcu.part conservation defects, found by the read-only totality walk
// BEFORE the generator ran. H1: a named part + family 'none' + unresolvable exited with NOTHING (no BOM
// MCU, no coverage line — the silent-omission class). H2: a named part + a resolvable family silently
// substituted the family-level part (the substitution class, epic #25, on the MCU axis). The fix: a
// named part request is its own coverage obligation, surfaced by the centralized detectCoverage() walk.
// Also here: the cross-path byte-equality lock (surfacing is SELECTION-INDEPENDENT — identical function
// lines and fold behavior with and without a selected MCU) and the pins for the A1/A2-as-chartered
// mechanisms, locked as verified (the button IS selected without an MCU; partless categories degrade to
// honest coverage lines, never a throw).

import { describe, it, expect } from 'vitest';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { applyRequirementsDefaults, DEFAULT_IO, type Requirements } from '../src/shared/models';
import { renderArtifactText } from '../src/presentation/render-text';
import { COVERAGE_HEADING } from '../src/presentation/honesty';

const recommender = new TrivialRecommender();
const provider = new FixtureComponentSearchProvider();

describe('#52 H1 — named mcu.part, family none, unresolvable: surfaced, never silent', () => {
  it('the coverage line names the part; the BOM stays honestly empty', async () => {
    const req = applyRequirementsDefaults({ mcu: { family: 'none', part: 'NOT-A-CATALOG-PART' } });
    const result = await recommender.recommend(req, provider);

    expect(result.bom.lines).toEqual([]);
    expect(result.coverage).toContainEqual({
      request: 'microcontroller part NOT-A-CATALOG-PART',
      reason: 'no matching part in the catalog',
    });
  });
});

describe('#52 H2 — named mcu.part unresolvable, resolvable family: the substitution is SURFACED', () => {
  it('the family part lands in the BOM AND the named-part line states the substitution', async () => {
    const req = applyRequirementsDefaults({ mcu: { family: 'esp32', part: 'ESP32-S3-WROOM' } });
    const result = await recommender.recommend(req, provider);

    expect(result.bom.lines.some((l) => l.mpn === 'ESP32-WROOM-32' && l.role === 'microcontroller')).toBe(true);
    expect(result.coverage).toContainEqual({
      request: 'microcontroller part ESP32-S3-WROOM',
      reason: 'no exact match in the catalog; a family-level esp32 part was selected instead',
    });
  });
});

describe('#52 — the non-firing boundaries (no false coverage lines)', () => {
  it('an exact catalog hit produces NO named-part line (any family)', async () => {
    for (const family of ['esp32', 'none'] as const) {
      const req = applyRequirementsDefaults({ mcu: { family, part: 'ESP32-WROOM-32' } });
      const result = await recommender.recommend(req, provider);
      expect(result.bom.lines.some((l) => l.mpn === 'ESP32-WROOM-32')).toBe(true);
      expect(result.coverage.some((c) => c.request.startsWith('microcontroller part'))).toBe(false);
    }
  });

  it('family none with NO named part stays silent — a requested absence is not an omission', async () => {
    const result = await recommender.recommend(applyRequirementsDefaults({ mcu: { family: 'none' } }), provider);
    expect(result.coverage).toEqual([]);
    expect(result.bom.lines).toEqual([]);
  });
});

// The A1 load-bearing lock (operator-ratified): the surfacing walk is SELECTION-INDEPENDENT. The same
// functions and io must yield BYTE-EQUAL coverage lines and unaccounted-io output whether an MCU was
// selected (selection ran fully) or not (family 'none' skipped MCU selection) — including the fold: the
// pots' analogIn folds into their coverage line identically on both paths, and motor-servo's pwmOut
// doubles (the documented unmapped no-fold residual) identically on both paths.
describe('cross-path byte-equality — surfacing is selection-independent (the A1 lock)', () => {
  it('function coverage AND the io audit are toEqual across MCU-selected vs family-none', async () => {
    const base: Partial<Requirements> = {
      projectType: 'robotics',
      functions: ['potentiometer', 'motor-servo'],
      io: { ...DEFAULT_IO, analogIn: 3, pwmOut: 2 },
    };
    const withMcu = await recommender.recommend(
      applyRequirementsDefaults({ ...base, mcu: { family: 'esp32' } }),
      provider,
    );
    const withoutMcu = await recommender.recommend(
      applyRequirementsDefaults({ ...base, mcu: { family: 'none' } }),
      provider,
    );

    expect(withoutMcu.coverage).toEqual(withMcu.coverage);
    expect(withoutMcu.unaccountedIo).toEqual(withMcu.unaccountedIo);
    // and the shared shape is the expected one: both tags surfaced; analogIn folded; pwmOut audited
    expect(withMcu.coverage.map((c) => c.request)).toEqual(['potentiometer (function)', 'motor-servo (function)']);
    expect(withMcu.unaccountedIo.map((u) => u.field)).toEqual(['pwmOut']);
  });
});

// PIN tests — the A1/A2-as-chartered mechanisms, locked as verified on main (green-on-arrival).
describe('pins — peripheral selection and honest degradation do not depend on the MCU', () => {
  it('button + family none: the button IS selected (BOM line), no coverage line, no signal net (degraded)', async () => {
    const req = applyRequirementsDefaults({ mcu: { family: 'none' }, functions: ['button'] });
    const result = await recommender.recommend(req, provider);

    expect(result.bom.lines.some((l) => l.role === 'pushbutton')).toBe(true);
    expect(result.coverage).toEqual([]);
    expect(result.netlist.nets.some((n) => n.name.endsWith('_SIGNAL'))).toBe(false); // no MCU -> no GPIO net
  });

  it('every partless-category tag + family none: recommend() RESOLVES; each tag gets its honest coverage line; the BOM stays empty', async () => {
    // Increment C (intent-preserving): rotary-encoder left this list when its EC11 fixture landed —
    // the loop locks the still-fixtureless categories.
    // Intent-shift (audio-output slice, flagged): speaker + audio-amplifier now HAVE exact fixtures,
    // so their empty-category wording would be false — with no controller (family none) the audio
    // chain stays unknown and each tag gets the honest chain-based disclosure instead. The BOM stays
    // empty on every path (nothing is placed on an unverified chain), which is this test's intent.
    const fixtureless = ['potentiometer', 'addressable-led-strip'] as const;
    const audioTags = ['speaker', 'audio-amplifier'] as const;
    const req = applyRequirementsDefaults({
      mcu: { family: 'none' },
      functions: [...fixtureless, ...audioTags],
    });
    const result = await recommender.recommend(req, provider); // a rejection here would fail the test

    expect(result.bom.lines).toEqual([]);
    for (const tag of fixtureless) {
      expect(result.coverage).toContainEqual({
        request: `${tag} (function)`,
        reason: 'no part available in its category',
      });
    }
    for (const tag of audioTags) {
      expect(result.coverage).toContainEqual({
        request: `${tag} (function)`,
        reason:
          'the audio output path could not be verified against the catalog — the part was not placed (see the audio output disclosure)',
      });
    }
    expect(result.audioChain?.status).toBe('unknown');
  });

  it('end-to-end render of the degraded design: visible omissions, no invented wiring', async () => {
    const req = applyRequirementsDefaults({
      mcu: { family: 'none' },
      functions: ['potentiometer', 'speaker'],
      io: { ...DEFAULT_IO, analogIn: 3 },
    });
    const result = await recommender.recommend(req, provider);
    const text = renderArtifactText(result);

    expect(text).toContain('(no parts)');
    expect(text).toContain(COVERAGE_HEADING);
    expect(text).toContain('potentiometer (function): no part available in its category');
    expect(text).toContain('(no connections)');
    expect(text).toContain('no part fulfills'); // the job-fitness claim renders violated -> "not met"
    expect(text).toContain('not met');
  });
});
