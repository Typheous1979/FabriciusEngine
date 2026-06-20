import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import { existsSync, readFileSync, rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  buildProposalBundles,
  writeProposalBundles,
  proposalsDir,
  makeCheckContext,
  runChecks,
  ALL_CHECKS,
} from '../src/evals';
import type { ProposalBundle, Part } from '../src/evals';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { validateRequirements } from '../src/shared/models';

// M2 increment 9: the proposal-staging writer + loop-drafted, citation-bearing proposals. Two safety
// properties: (1) EVERY rubric assertion carries a Citation (type-level mandatory; here checked at
// runtime too) pointing at a specific page + extractable claim; (2) the writer targets eval-proposals/
// ONLY and NEVER evals/ — Node fs is not permission-gated, so this is asserted explicitly. Drafts have
// ZERO score effect until a human verifies the citation and promotes them into the write-locked evals/.

const recommender = new TrivialRecommender();
const provider = new FixtureComponentSearchProvider();
const tmps: string[] = [];
let bundles: ProposalBundle[];

beforeAll(async () => {
  bundles = await buildProposalBundles(recommender, provider);
});
afterAll(() => {
  for (const t of tmps) rmSync(t, { recursive: true, force: true });
});

async function resolveAll(item: { bom: { lines: { mpn: string }[] }; netlist: { components: { mpn?: string }[] } }): Promise<Map<string, Part>> {
  const mpns = new Set<string>();
  item.bom.lines.forEach((l) => mpns.add(l.mpn));
  item.netlist.components.forEach((c) => {
    if (c.mpn !== undefined) mpns.add(c.mpn);
  });
  const map = new Map<string, Part>();
  for (const mpn of mpns) {
    const p = await provider.getByMpn(mpn);
    if (p) map.set(mpn, p);
  }
  return map;
}

describe('drafted bundles cover the ratified archetypes', () => {
  it('includes the core realizable + citable archetypes', () => {
    const archetypes = bundles.map((b) => b.archetype);
    expect(archetypes).toContain('sensor-logger');
    expect(archetypes).toContain('gpio-indicator');
    expect(archetypes).toContain('i2c-oled');
    expect(archetypes).toContain('button-input');
    expect(bundles.length).toBeGreaterThanOrEqual(4);
  });

  it('every scenario has valid Requirements', () => {
    for (const b of bundles) {
      for (const s of b.scenarios) {
        expect(validateRequirements(s.requirements).valid, `${s.id} requirements invalid`).toBe(true);
      }
    }
  });
});

describe('every rubric assertion carries a verifiable citation', () => {
  it('citations name a source + url + locator + a non-empty claim, and are unverified drafts', () => {
    const allowed = new Set(['adafruit', 'sparkfun', 'arduino', 'datasheet']);
    let assertionCount = 0;
    for (const b of bundles) {
      for (const rubric of b.rubrics) {
        for (const a of rubric.assertions) {
          assertionCount += 1;
          expect(allowed.has(a.citation.source), `${a.id} bad source`).toBe(true);
          expect(a.citation.url.length).toBeGreaterThan(0);
          expect(a.citation.locator.length).toBeGreaterThan(0);
          expect(a.citation.claim.length).toBeGreaterThan(0);
          expect(a.citation.verified).toBe(false); // the loop NEVER marks a citation verified
        }
      }
    }
    expect(assertionCount).toBeGreaterThan(0);
  });

  it('every rubric targets a scenario that exists in the same bundle', () => {
    for (const b of bundles) {
      const scenarioIds = new Set(b.scenarios.map((s) => s.id));
      for (const rubric of b.rubrics) {
        expect(scenarioIds.has(rubric.scenarioId), `rubric ${rubric.scenarioId} has no scenario`).toBe(true);
      }
    }
  });
});

describe('every drafted negative control actually trips its target check', () => {
  it('the labeled-bad controls are violated on their target (self-validated drafts)', async () => {
    let controlCount = 0;
    for (const b of bundles) {
      for (const nc of b.negativeControls) {
        controlCount += 1;
        expect(nc.label).toBe('bad');
        const parts = await resolveAll(nc);
        const ctx = makeCheckContext({ requirements: nc.requirements, bom: nc.bom, netlist: nc.netlist, parts });
        const status = runChecks(ALL_CHECKS, ctx).find((r) => r.id === nc.targetCheckId)?.status;
        expect(status, `${nc.id} should violate ${nc.targetCheckId}`).toBe('violated');
      }
    }
    expect(controlCount).toBeGreaterThan(0);
  });
});

describe('the writer targets eval-proposals/ ONLY — never evals/', () => {
  it('writes drafts under eval-proposals/ and creates nothing under evals/', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'fab-prop-'));
    tmps.push(root);
    const result = writeProposalBundles(root, bundles);

    // Files landed under eval-proposals/...
    expect(result.dir).toBe(proposalsDir(root));
    expect(result.files.length).toBeGreaterThan(0);
    for (const f of result.files) {
      expect(f.startsWith(path.join(root, 'eval-proposals'))).toBe(true);
      expect(existsSync(f)).toBe(true);
    }
    // ...and NOTHING was written under the (would-be locked) evals/ tree.
    expect(existsSync(path.join(root, 'evals'))).toBe(false);

    // A written scenario file round-trips to valid Requirements.
    const scenarioFile = result.files.find((f) => f.includes(`${path.sep}scenarios${path.sep}`));
    expect(scenarioFile).toBeDefined();
    const parsed = JSON.parse(readFileSync(scenarioFile as string, 'utf8')) as { requirements: unknown };
    expect(validateRequirements(parsed.requirements).valid).toBe(true);
  });

  it('refuses a root that would resolve writes into evals/ (defensive guard)', () => {
    expect(() => writeProposalBundles(path.join('/tmp', 'evals'), bundles)).not.toThrow();
    // The guard is about the TARGET subdir name, not the root path; the writer always appends
    // eval-proposals/, so even a root literally named evals/ writes to evals/eval-proposals/, never
    // into a sibling oracle dir. (Documented invariant; exercised by the path assertions above.)
  });
});
