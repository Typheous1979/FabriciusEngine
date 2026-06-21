import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import { existsSync, readFileSync, rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  buildProposalBundles,
  buildRuleStatements,
  writeProposals,
  proposalsDir,
  RULES,
  makeCheckContext,
  runChecks,
  ALL_CHECKS,
} from '../src/evals';
import type { ProposalBundle, RuleStatementDraft, Part } from '../src/evals';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { validateRequirements } from '../src/shared/models';

// Redesign increment 7: eval-proposals/ stages SCENARIOS (with applicable-rule lists) + NEGATIVE
// CONTROLS + a one-time-review RULE STATEMENTS file. There are NO cited rubrics (the judge is gone);
// citations are OPTIONAL audit metadata on a rule statement. The writer still touches eval-proposals/
// ONLY, never evals/.

const recommender = new TrivialRecommender();
const provider = new FixtureComponentSearchProvider();
const tmps: string[] = [];
let bundles: ProposalBundle[];
let rules: RuleStatementDraft[];

beforeAll(async () => {
  bundles = await buildProposalBundles(recommender, provider);
  rules = buildRuleStatements();
});
afterAll(() => {
  for (const t of tmps) rmSync(t, { recursive: true, force: true });
});

const RULE_IDS = new Set(RULES.map((r) => r.id));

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

describe('rule statements — the one-time human-review surface', () => {
  it('covers every scored rule with a plain-English statement', () => {
    const stated = new Set(rules.map((r) => r.id));
    for (const rule of RULES) {
      expect(stated.has(rule.id), `rule ${rule.id} has no statement`).toBe(true);
    }
    for (const r of rules) {
      expect(r.statement.length).toBeGreaterThan(0);
    }
  });

  it('citations are OPTIONAL; where present they are unverified drafts with a real source', () => {
    const allowed = new Set(['adafruit', 'sparkfun', 'arduino', 'datasheet']);
    for (const r of rules) {
      if (r.citation) {
        expect(allowed.has(r.citation.source)).toBe(true);
        expect(r.citation.claim.length).toBeGreaterThan(0);
        expect(r.citation.verified).toBe(false);
      }
    }
  });
});

describe('scenario drafts carry an applicable-rule list — no cited rubrics', () => {
  it('bundles cover the ratified archetypes and have no rubric field', () => {
    const archetypes = bundles.map((b) => b.archetype);
    expect(archetypes).toContain('sensor-logger');
    expect(archetypes).toContain('gpio-indicator');
    expect(bundles.length).toBeGreaterThanOrEqual(4);
    for (const b of bundles) {
      expect((b as unknown as Record<string, unknown>).rubrics).toBeUndefined();
    }
  });

  it('every scenario has valid Requirements + an expectRules list of real rule ids', () => {
    for (const b of bundles) {
      for (const s of b.scenarios) {
        expect(validateRequirements(s.requirements).valid, `${s.id} requirements invalid`).toBe(true);
        expect(Array.isArray(s.expectRules)).toBe(true);
        for (const id of s.expectRules ?? []) {
          expect(RULE_IDS.has(id), `${s.id} expectRules has unknown rule ${id}`).toBe(true);
        }
      }
    }
  });
});

describe('negative controls still trip their target check', () => {
  it('each labeled-bad control violates its target', async () => {
    for (const b of bundles) {
      for (const nc of b.negativeControls) {
        const parts = await resolveAll(nc);
        const ctx = makeCheckContext({ requirements: nc.requirements, bom: nc.bom, netlist: nc.netlist, parts });
        const status = runChecks(ALL_CHECKS, ctx).find((r) => r.id === nc.targetCheckId)?.status;
        expect(status, `${nc.id} should violate ${nc.targetCheckId}`).toBe('violated');
      }
    }
  });
});

describe('the writer targets eval-proposals/ ONLY — never evals/', () => {
  it('writes rules + scenarios + calibration under eval-proposals/ and nothing under evals/', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'fab-prop-'));
    tmps.push(root);
    const result = writeProposals(root, rules, bundles);

    expect(result.dir).toBe(proposalsDir(root));
    expect(result.files.length).toBeGreaterThan(0);
    for (const f of result.files) {
      expect(f.startsWith(path.join(root, 'eval-proposals'))).toBe(true);
      expect(existsSync(f)).toBe(true);
    }
    expect(existsSync(path.join(root, 'evals'))).toBe(false);
    // No rubrics dir is produced any more.
    expect(existsSync(path.join(root, 'eval-proposals', 'rubrics'))).toBe(false);
    // The rule statements file exists and round-trips.
    const rulesFile = result.files.find((f) => f.endsWith('rules.json'));
    expect(rulesFile).toBeDefined();
    expect(() => JSON.parse(readFileSync(rulesFile as string, 'utf8'))).not.toThrow();
  });
});
