// Oracle loaders (M2 increment 6). They read the source-of-truth ONLY from `evals/`. There is NO
// function here that joins or reads `eval-proposals/` — that staging dir (increment 9) is write-only
// from the runner's perspective; a draft there has zero effect on any score until a human promotes it
// into the write-locked `evals/`. Absence is first-class: a missing dir/file yields `[]` / UNSET,
// which drives the empty-oracle bootstrap. Malformed oracle data fails LOUD (it must never silently
// pass), because bad oracle data would corrupt every score.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { validateRequirements, validateBom, validateNetlist } from '../../shared/models/validate';
import { UNSET, type Thresholds } from '../scoring/thresholds';
import type { Scenario, CalibrationItem } from './oracle-types';
import type { JudgeAssertion } from '../judge/judge-client';

/** The ONLY oracle directory name the runner ever reads from. */
export const ORACLE_DIRNAME = 'evals';
/** The staging dir the loop drafts into. Named here for documentation; NEVER read by a loader. */
export const PROPOSALS_DIRNAME = 'eval-proposals';

/** Resolve the oracle dir for a repo root. The runner reads only from here. */
export function oracleDir(root: string): string {
  return path.join(root, ORACLE_DIRNAME);
}

function readJsonFiles(dir: string): { file: string; data: unknown }[] {
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => {
      const full = path.join(dir, f);
      try {
        return { file: full, data: JSON.parse(readFileSync(full, 'utf8')) as unknown };
      } catch (err) {
        throw new Error(`oracle: malformed JSON in ${full}: ${(err as Error).message}`);
      }
    });
}

function asRecord(data: unknown, where: string): Record<string, unknown> {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new Error(`oracle: expected an object in ${where}`);
  }
  return data as Record<string, unknown>;
}

/** Load scenarios from `<oracle>/scenarios/*.json`, validating each Requirements. */
export function loadScenarios(oracle: string): Scenario[] {
  const out: Scenario[] = [];
  for (const { file, data } of readJsonFiles(path.join(oracle, 'scenarios'))) {
    const rec = asRecord(data, file);
    if (typeof rec.id !== 'string' || typeof rec.archetype !== 'string') {
      throw new Error(`oracle: scenario in ${file} needs string id + archetype`);
    }
    const v = validateRequirements(rec.requirements);
    if (!v.valid) {
      throw new Error(`oracle: scenario ${rec.id} has invalid requirements: ${v.errors.join('; ')}`);
    }
    const scenario: Scenario = {
      id: rec.id,
      archetype: rec.archetype,
      requirements: rec.requirements as Scenario['requirements'],
    };
    if (rec.smoke === true) {
      scenario.smoke = true;
    }
    out.push(scenario);
  }
  return out;
}

/** Load rubrics from `<oracle>/rubrics/*.json` keyed by scenarioId. Every assertion MUST be cited. */
export function loadRubrics(oracle: string): Map<string, JudgeAssertion[]> {
  const map = new Map<string, JudgeAssertion[]>();
  for (const { file, data } of readJsonFiles(path.join(oracle, 'rubrics'))) {
    const rec = asRecord(data, file);
    if (typeof rec.scenarioId !== 'string' || !Array.isArray(rec.assertions)) {
      throw new Error(`oracle: rubric in ${file} needs scenarioId + assertions[]`);
    }
    const assertions: JudgeAssertion[] = rec.assertions.map((a, i) => {
      const ar = asRecord(a, `${file} assertion ${i}`);
      if (typeof ar.id !== 'string' || typeof ar.statement !== 'string' || typeof ar.citationRef !== 'string' || ar.citationRef.trim() === '') {
        throw new Error(`oracle: rubric ${rec.scenarioId} assertion ${i} needs id + statement + non-empty citationRef`);
      }
      return { id: ar.id, statement: ar.statement, citationRef: ar.citationRef };
    });
    map.set(rec.scenarioId, assertions);
  }
  return map;
}

/** Load calibration items from `<oracle>/calibration/*.json`, validating requirements + artifact. */
export function loadCalibration(oracle: string): CalibrationItem[] {
  const out: CalibrationItem[] = [];
  for (const { file, data } of readJsonFiles(path.join(oracle, 'calibration'))) {
    const rec = asRecord(data, file);
    if (typeof rec.id !== 'string' || (rec.label !== 'good' && rec.label !== 'bad')) {
      throw new Error(`oracle: calibration item in ${file} needs string id + label 'good'|'bad'`);
    }
    const vr = validateRequirements(rec.requirements);
    const vb = validateBom(rec.bom);
    const vn = validateNetlist(rec.netlist);
    if (!vr.valid || !vb.valid || !vn.valid) {
      const errs = [...vr.errors, ...vb.errors, ...vn.errors].join('; ');
      throw new Error(`oracle: calibration item ${rec.id} is invalid: ${errs}`);
    }
    const item: CalibrationItem = {
      id: rec.id,
      label: rec.label,
      requirements: rec.requirements as CalibrationItem['requirements'],
      bom: rec.bom as CalibrationItem['bom'],
      netlist: rec.netlist as CalibrationItem['netlist'],
    };
    if (Array.isArray(rec.rubric)) {
      item.rubric = rec.rubric as JudgeAssertion[];
    }
    if (typeof rec.mutationOf === 'string') {
      item.mutationOf = rec.mutationOf;
    }
    out.push(item);
  }
  return out;
}

/** Load thresholds from `<oracle>/thresholds.json`. Absent file or field => UNSET (ungated). */
export function loadThresholds(oracle: string): Thresholds {
  const file = path.join(oracle, 'thresholds.json');
  if (!existsSync(file)) {
    return { minScenarioScore: UNSET, minSuiteMean: UNSET };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    throw new Error(`oracle: malformed thresholds.json: ${(err as Error).message}`);
  }
  const rec = asRecord(parsed, file);
  const num = (v: unknown): number | typeof UNSET => (typeof v === 'number' ? v : UNSET);
  return { minScenarioScore: num(rec.minScenarioScore), minSuiteMean: num(rec.minSuiteMean) };
}
