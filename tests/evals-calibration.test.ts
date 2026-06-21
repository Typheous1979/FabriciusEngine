import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { computeMetrics, runCalibration } from '../src/evals';
import { loadCalibration, oracleDir } from '../src/evals';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { applyRequirementsDefaults } from '../src/shared/models';
import type { CalibrationItem, LabeledPrediction } from '../src/evals';

// The calibration-metrics machinery (ADR-0013): PROVE the deterministic RULE SET fails broken designs
// and passes good ones — measured as precision / recall / negative-control-failure-rate. No judge.
// Scoring is purely deterministic (binary {0,1.0}); the four confusion cases are constructed from
// clean vs. broken artifacts, which also models the real blind spots: FP = a bad-labeled design that
// passes every rule (the completeness gap); FN = a good-labeled design a rule flags.

const provider = new FixtureComponentSearchProvider();
const tmps: string[] = [];
afterAll(() => {
  for (const t of tmps) rmSync(t, { recursive: true, force: true });
});

const req = applyRequirementsDefaults({
  projectType: 'sensor-logger',
  mcu: { family: 'esp32' },
  supply: { railVolts: 3.3, source: 'usb' },
});

// Clean: ESP32 with connected power + GND, no requested functions -> every rule satisfied -> score 1.0.
function clean() {
  return {
    bom: { lines: [{ mpn: 'ESP32-WROOM-32', provider: 'fixture', quantity: 1, role: 'mcu' }] },
    netlist: {
      components: [
        {
          ref: 'U1',
          kind: 'mcu',
          mpn: 'ESP32-WROOM-32',
          pins: [
            { id: 'VCC', name: 'VCC', role: 'power' as const },
            { id: 'GND', name: 'GND', role: 'GND' as const },
          ],
        },
      ],
      nets: [
        { name: 'VCC', connections: [{ component: 'U1', pin: 'VCC' }] },
        { name: 'GND', connections: [{ component: 'U1', pin: 'GND' }] },
      ],
    },
  };
}

// Broken: references an unresolvable mpn -> parts-resolvable VIOLATED -> score hard-caps to 0.
function broken() {
  return {
    bom: { lines: [{ mpn: 'GHOST-MPN', provider: 'fixture', quantity: 1, role: 'x' }] },
    netlist: {
      components: [{ ref: 'X1', kind: 'other', mpn: 'GHOST-MPN', pins: [{ id: '1', name: 'p', role: 'passive' as const }] }],
      nets: [{ name: 'N', connections: [{ component: 'X1', pin: '1' }] }],
    },
  };
}

describe('computeMetrics — pure confusion -> precision/recall/NCFR', () => {
  it('computes exact metrics from a labeled prediction set', () => {
    const preds: LabeledPrediction[] = [
      { id: 'a', label: 'good', predicted: 'pass' }, // TP
      { id: 'b', label: 'good', predicted: 'fail' }, // FN
      { id: 'c', label: 'bad', predicted: 'fail' }, // TN
      { id: 'd', label: 'bad', predicted: 'pass' }, // FP
    ];
    const m = computeMetrics(preds);
    expect(m.confusion).toEqual({ tp: 1, fp: 1, tn: 1, fn: 1 });
    expect(m.precision).toBeCloseTo(0.5, 10);
    expect(m.recall).toBeCloseTo(0.5, 10);
    expect(m.negativeControlFailureRate).toBeCloseTo(0.5, 10); // TN/(TN+FP)
    expect(m.accuracy).toBeCloseTo(0.5, 10);
  });

  it('reports null NCFR when there are no negative controls', () => {
    const m = computeMetrics([{ id: 'x', label: 'good', predicted: 'pass' }]);
    expect(m.precision).toBe(1);
    expect(m.recall).toBe(1);
    expect(m.negativeControlFailureRate).toBeNull();
  });

  it('a perfect negative-control failure rate when every bad design is caught', () => {
    const m = computeMetrics([
      { id: 'g', label: 'good', predicted: 'pass' },
      { id: 'b1', label: 'bad', predicted: 'fail' },
      { id: 'b2', label: 'bad', predicted: 'fail' },
    ]);
    expect(m.negativeControlFailureRate).toBe(1);
  });
});

describe('runCalibration — deterministic scoring over labeled artifacts', () => {
  it('classifies clean vs broken at a threshold and reports exact metrics', async () => {
    const items: CalibrationItem[] = [
      { id: 'good_clean', label: 'good', requirements: req, ...clean() }, // 1.0 -> pass -> TP
      { id: 'good_broken', label: 'good', requirements: req, ...broken() }, // 0 -> fail -> FN
      { id: 'bad_broken', label: 'bad', requirements: req, ...broken() }, // 0 -> fail -> TN
      { id: 'bad_clean', label: 'bad', requirements: req, ...clean() }, // 1.0 -> pass -> FP (blind spot)
    ];

    const run = await runCalibration({ provider, items, threshold: 0.5 });

    expect(run.metrics.confusion).toEqual({ tp: 1, fp: 1, tn: 1, fn: 1 });
    expect(run.metrics.precision).toBeCloseTo(0.5, 10);
    expect(run.metrics.recall).toBeCloseTo(0.5, 10);
    expect(run.metrics.negativeControlFailureRate).toBeCloseTo(0.5, 10);

    const byId = new Map(run.outcomes.map((o) => [o.id, o]));
    expect(byId.get('bad_broken')?.score).toBe(0); // structural hard-cap caught it
    expect(byId.get('good_clean')?.predicted).toBe('pass');
  });
});

describe('loadCalibration — from evals/calibration/ only', () => {
  it('loads labeled items and feeds them to runCalibration', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'fab-cal-'));
    tmps.push(root);
    const dir = path.join(root, 'evals', 'calibration');
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'g1.json'), JSON.stringify({ id: 'g1', label: 'good', requirements: req, ...clean() }));
    writeFileSync(path.join(dir, 'b1.json'), JSON.stringify({ id: 'b1', label: 'bad', requirements: req, ...broken() }));

    const items = loadCalibration(oracleDir(root));
    expect(items.map((i) => i.id).sort()).toEqual(['b1', 'g1']);

    const run = await runCalibration({ provider, items, threshold: 0.5 });
    // g1 clean -> pass(TP); b1 broken -> fail(TN)
    expect(run.metrics.confusion).toEqual({ tp: 1, fp: 0, tn: 1, fn: 0 });
    expect(run.metrics.negativeControlFailureRate).toBe(1);
  });
});
