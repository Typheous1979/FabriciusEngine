// #56 — in-conversation honesty reaches the rendered artifact. The adversary run proved the gap: the
// recovery machinery (#47/#49) and the notes-routing guidance are honest IN CONVERSATION, but the
// deliverable carried no trace (conv 1/9: GPS notes-routed, render-invisible; conv 2: the L298N).
// The fix (operator-approved): RecommendationResult gains the sibling seam — `unrepresentable` (the
// failed extraction values, populated at the SESSION seam because they are conversation state, never by
// recommend()) and `designNotes` (recommend()'s verbatim passthrough of Requirements.notes) — rendered
// under one honesty.ts-sourced heading. DEDUP RULE (operator-ratified): a value already surfaced as a
// coverage line renders exactly once — never double-listed.

import { describe, it, expect } from 'vitest';
import { renderArtifactText } from '../src/presentation/render-text';
import {
  UNREPRESENTABLE_HEADING,
  UNREPRESENTABLE_SUFFIX,
  DESIGN_NOTES_LABEL,
} from '../src/presentation/honesty';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { LlmConversationModule } from '../src/modules/conversation/conversation-module';
import { MockLlmClient } from '../src/shared/llm/mock-llm-client';
import { generateDesign } from '../src/application/interview-session';
import { applyRequirementsDefaults } from '../src/shared/models';
import type { RecommendationResult } from '../src/modules/recommend/recommender';

const recommender = new TrivialRecommender();
const provider = new FixtureComponentSearchProvider();

function baseResult(): RecommendationResult {
  return {
    bom: { lines: [] },
    netlist: { components: [], nets: [] },
    claims: [],
    coverage: [],
    unaccountedIo: [],
  };
}

describe('renderArtifactText — the unrepresentable block (#56)', () => {
  it('both fields absent -> byte-identical render, no heading (back-compat)', () => {
    const text = renderArtifactText(baseResult());
    expect(text).not.toContain(UNREPRESENTABLE_HEADING);
    expect(text).not.toContain(DESIGN_NOTES_LABEL);
  });

  it('failed values render VERBATIM under the heading, each with the notes suffix', () => {
    const text = renderArtifactText({ ...baseResult(), unrepresentable: ['motor-dc', 'motor-driver'] });
    expect(text).toContain(UNREPRESENTABLE_HEADING);
    expect(text).toContain(`- motor-dc${UNREPRESENTABLE_SUFFIX}`);
    expect(text).toContain(`- motor-driver${UNREPRESENTABLE_SUFFIX}`);
  });

  it('designNotes render verbatim under the same heading (the conv-9 class: notes-routed, no failure)', () => {
    const notes = 'GPS module (Neo-6M serial GPS) - not in allowed function tags; connects via UART.';
    const text = renderArtifactText({ ...baseResult(), designNotes: notes });
    expect(text).toContain(UNREPRESENTABLE_HEADING);
    expect(text).toContain(`${DESIGN_NOTES_LABEL}${notes}`);
  });

  it('DEDUP (operator-ratified): a value already coverage-lined as "<v> (function)" renders exactly once', () => {
    const result: RecommendationResult = {
      ...baseResult(),
      coverage: [{ request: 'speaker (function)', reason: 'no part available in its category' }],
      unrepresentable: ['speaker'],
    };
    const text = renderArtifactText(result);
    expect(text).toContain('speaker (function): no part available in its category'); // the one surface
    expect(text).not.toContain(`- speaker${UNREPRESENTABLE_SUFFIX}`); // never a second listing
    expect(text).not.toContain(UNREPRESENTABLE_HEADING); // nothing left for the block -> no heading
  });

  it('DEDUP exact-match arm: a value equal to a coverage request verbatim is suppressed too', () => {
    const result: RecommendationResult = {
      ...baseResult(),
      coverage: [{ request: 'microcontroller part Arduino Uno', reason: 'no matching part in the catalog' }],
      unrepresentable: ['microcontroller part Arduino Uno', 'motor-dc'],
    };
    const text = renderArtifactText(result);
    expect(text).not.toContain(`- microcontroller part Arduino Uno${UNREPRESENTABLE_SUFFIX}`);
    expect(text).toContain(`- motor-dc${UNREPRESENTABLE_SUFFIX}`); // the non-colliding value stays
  });
});

describe('recommend() — the designNotes passthrough (verbatim, no interpretation)', () => {
  it('Requirements.notes flows to result.designNotes byte-for-byte', async () => {
    const req = applyRequirementsDefaults({ notes: 'the L298N driver is recorded here' });
    const result = await recommender.recommend(req, provider);
    expect(result.designNotes).toBe('the L298N driver is recorded here');
  });

  it('absent notes -> absent designNotes (never an empty-string line)', async () => {
    const result = await recommender.recommend(applyRequirementsDefaults({}), provider);
    expect(result.designNotes).toBeUndefined();
  });
});

describe('generateDesign — the session seam populates `unrepresentable` (the conv-1 shape, deterministic)', () => {
  it('prior failed values + notes-carrying success -> the printed render shows BOTH honesty channels', async () => {
    // The exact recovered shape: an earlier generation failed on 'motor-dc'; the pre-seeded retry
    // succeeds with the part recorded in notes. The rendered deliverable must now say so.
    const mock = new MockLlmClient({
      structured: { projectType: 'robotics', functions: [], notes: 'DC motors recorded here (no tag)' },
    });
    const printed: string[] = [];
    const outcome = await generateDesign(
      { conversation: new LlmConversationModule(mock), recommender, provider },
      { turns: [{ role: 'user', content: 'a rover with two DC motors' }] },
      (l) => printed.push(l),
      ['motor-dc'],
    );

    expect(outcome.ok).toBe(true);
    const rendered = outcome.ok ? outcome.rendered : '';
    expect(rendered).toContain(UNREPRESENTABLE_HEADING);
    expect(rendered).toContain(`- motor-dc${UNREPRESENTABLE_SUFFIX}`); // the mechanical channel
    expect(rendered).toContain(`${DESIGN_NOTES_LABEL}DC motors recorded here (no tag)`); // the prose channel
    expect(printed.some((l) => l.includes(UNREPRESENTABLE_HEADING))).toBe(true); // and the user SAW it
  });

  it('no prior failures + no notes -> render unchanged (the CLI happy path is byte-identical)', async () => {
    const mock = new MockLlmClient({ structured: { projectType: 'other', functions: [] } });
    const outcome = await generateDesign(
      { conversation: new LlmConversationModule(mock), recommender, provider },
      { turns: [] },
      () => undefined,
      [],
    );
    expect(outcome.ok).toBe(true);
    expect(outcome.ok ? outcome.rendered : 'x').not.toContain(UNREPRESENTABLE_HEADING);
  });
});
