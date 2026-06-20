import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { runEval, buildReport, oracleDir, loadScenarios } from '../src/evals';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { MockJudgeClient } from '../src/evals/judge';
import { applyRequirementsDefaults } from '../src/shared/models';
import type { Scenario } from '../src/evals';

// M2 increment 6: the io/ loaders (source-of-truth = `evals/` ONLY), the empty-oracle bootstrap
// (CI stays green BEFORE the human authors any oracle data), and the runner that wires checks +
// scoring + the mock judge. The load-bearing invariant under test: the runner reads `evals/` and
// NEVER `eval-proposals/` — a well-formed draft sitting in eval-proposals/ has zero effect on a score.

const recommender = new TrivialRecommender();
const provider = new FixtureComponentSearchProvider();
const judge = new MockJudgeClient();
const tmps: string[] = [];

function makeRoot(): string {
  const root = mkdtempSync(path.join(tmpdir(), 'fab-eval-'));
  tmps.push(root);
  return root;
}

function writeScenario(root: string, dir: 'evals' | 'eval-proposals', scenario: Scenario): void {
  const sdir = path.join(root, dir, 'scenarios');
  mkdirSync(sdir, { recursive: true });
  writeFileSync(path.join(sdir, `${scenario.id}.json`), JSON.stringify(scenario, null, 2));
}

const sensorLogger: Scenario = {
  id: 's1-sensor-logger',
  archetype: 'sensor-logger',
  requirements: applyRequirementsDefaults({
    projectType: 'sensor-logger',
    mcu: { family: 'esp32' },
    supply: { railVolts: 3.3, source: 'usb' },
    functions: ['temperature', 'display-led'],
  }),
};

afterAll(() => {
  for (const t of tmps) rmSync(t, { recursive: true, force: true });
});

describe('empty-oracle bootstrap', () => {
  it('emits empty-oracle and exits 0 when evals/ has no scenarios (gate wired, not green)', async () => {
    const root = makeRoot();
    mkdirSync(path.join(root, 'evals'), { recursive: true }); // present but empty
    const report = await runEval({ root, mode: 'smoke', recommender, provider, judge });

    expect(report.status).toBe('empty-oracle');
    expect(report.exitCode).toBe(0);
    expect(report.scenarioCount).toBe(0);
    expect(report.gate).toBeNull();
    expect(report.judgeModel).toBe('mock'); // CI-safety: never a live model
  });
});

describe('runner over a loaded scenario', () => {
  it('recommends, checks, scores, and reports with the mock judge', async () => {
    const root = makeRoot();
    writeScenario(root, 'evals', sensorLogger);
    const report = await runEval({ root, mode: 'full', recommender, provider, judge });

    expect(report.status).toBe('ok');
    expect(report.scenarioCount).toBe(1);
    expect(report.judgeModel).toBe('mock');
    expect(report.outcomes[0].archetype).toBe('sensor-logger');
    expect(report.suite?.meanScore).not.toBeNull();
    // No thresholds.json present -> gate is wired but ungated.
    expect(report.gate?.passed).toBeNull();
    expect(report.selfConsistent).toBe(true);
    expect(report.exitCode).toBe(0);
  });
});

describe('source-of-truth is evals/ ONLY — eval-proposals/ is ignored', () => {
  it('a well-formed draft in eval-proposals/ has zero effect on the run', async () => {
    const root = makeRoot();
    writeScenario(root, 'evals', sensorLogger);
    // A DIFFERENT, well-formed scenario staged in eval-proposals/ — the runner must not see it.
    writeScenario(root, 'eval-proposals', {
      id: 'p1-should-be-ignored',
      archetype: 'gpio-indicator',
      requirements: applyRequirementsDefaults({ projectType: 'indicator-display', mcu: { family: 'esp32' } }),
    });

    const report = await runEval({ root, mode: 'full', recommender, provider, judge });
    const ids = report.outcomes.map((o) => o.scenarioId);
    expect(ids).toEqual(['s1-sensor-logger']);
    expect(ids).not.toContain('p1-should-be-ignored');

    // And the loader, called directly on the oracle dir, also ignores eval-proposals/.
    const loaded = loadScenarios(oracleDir(root)).map((s) => s.id);
    expect(loaded).toEqual(['s1-sensor-logger']);
  });
});

describe('thresholds wiring', () => {
  it('a set threshold gates the run; absent thresholds leave it ungated (null)', async () => {
    const root = makeRoot();
    writeScenario(root, 'evals', sensorLogger);
    writeFileSync(path.join(root, 'evals', 'thresholds.json'), JSON.stringify({ minSuiteMean: 0.5 }));

    const report = await runEval({ root, mode: 'full', recommender, provider, judge });
    expect(report.gate?.passed).toBe(true); // clean scenario scores 1.0 >= 0.5
    expect(report.exitCode).toBe(0);
  });

  it('an impossible threshold fails the gate and sets exit code 1', async () => {
    const root = makeRoot();
    writeScenario(root, 'evals', sensorLogger);
    writeFileSync(path.join(root, 'evals', 'thresholds.json'), JSON.stringify({ minSuiteMean: 1.01 }));

    const report = await runEval({ root, mode: 'full', recommender, provider, judge });
    expect(report.gate?.passed).toBe(false);
    expect(report.exitCode).toBe(1);
  });
});

describe('report emitter', () => {
  it('produces parseable machine JSON and a human table', async () => {
    const root = makeRoot();
    writeScenario(root, 'evals', sensorLogger);
    const report = await runEval({ root, mode: 'full', recommender, provider, judge });
    const { json, table } = buildReport(report);

    expect(() => JSON.parse(json)).not.toThrow();
    expect(JSON.parse(json).status).toBe('ok');
    expect(table).toContain('sensor-logger');
    expect(table).toContain('judge=mock');
  });
});
