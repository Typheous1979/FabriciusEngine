// The NEUTRAL APPLICATION SEAM (Phase 1 local runtime bridge). The interview session loop and the
// generation step used to live under src/cli/ because the CLI was their only caller. Three callers now
// exist — the CLI, the adversary, and the local API server — and the server must not import application
// behavior from a command-line module. These tests lock the relocation and, more importantly, lock the
// NON-DUPLICATION: there is exactly one implementation of conversation, completion, extraction-recovery,
// generation and session-seam honesty behavior, and everyone consumes it.

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { enrichWithSessionHonesty, recoveryMessage } from '../src/application/interview-session';
import type { RecommendationResult } from '../src/modules/recommend/recommender';

const srcDir = fileURLToPath(new URL('../src/', import.meta.url));
const read = (rel: string): string => readFileSync(join(srcDir, rel), 'utf8');

function sources(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...sources(full));
    else if (/\.tsx?$/.test(entry)) out.push(full);
  }
  return out;
}

const baseResult: RecommendationResult = {
  bom: { lines: [] },
  netlist: { components: [], nets: [] },
  claims: [],
  coverage: [],
  unaccountedIo: [],
};

describe('the seam lives in a neutral location', () => {
  it('src/cli/ holds only command-line entry points — no session behavior', () => {
    // INTENT SHIFT (#94): a second ENTRY POINT joined the first — the keyless preflight-replay
    // command. The guard's purpose is unchanged (no session behavior may live in cli/, which the
    // sibling assertions below still enforce); only the allowed entry-point list grew.
    expect(readdirSync(join(srcDir, 'cli')).sort()).toEqual(['interview.ts', 'preflight-replay.ts']);
  });

  it('the CLI and the adversary consume the relocated seam', () => {
    for (const file of ['cli/interview.ts', 'adversary/driver.ts', 'adversary/cli.ts']) {
      expect(read(file)).toContain('application/interview-session');
      expect(read(file)).not.toContain('cli/interview-session');
    }
  });

  it('NOTHING imports the retired src/cli/interview-session path', () => {
    const offenders = sources(srcDir).filter((f) => readFileSync(f, 'utf8').includes('cli/interview-session'));
    expect(offenders).toEqual([]);
  });
});

describe('the server never reaches into src/cli/', () => {
  it('no module under src/api/ imports from the CLI', () => {
    const offenders: string[] = [];
    for (const file of sources(join(srcDir, 'api'))) {
      for (const spec of [...readFileSync(file, 'utf8').matchAll(/from '([^']+)'/g)].map((m) => m[1])) {
        if (/\/cli\/|^\.\.\/cli/.test(spec)) offenders.push(`${file} imports ${spec}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('the API handlers import the honesty behavior rather than re-typing it', () => {
    const handlers = read('api/handlers.ts');
    expect(handlers).toContain("from '../application/interview-session'");
    expect(handlers).toContain('recoveryMessage');
    expect(handlers).toContain('enrichWithSessionHonesty');
    // The recovery wording itself must exist in exactly one place.
    expect(handlers).not.toContain("I couldn't represent these as known part types");
  });

  it('the recovery wording is authored once, in the application seam', () => {
    const offenders = sources(srcDir).filter(
      (f) =>
        !f.endsWith(join('application', 'interview-session.ts')) &&
        readFileSync(f, 'utf8').includes("couldn't represent these as known part types"),
    );
    expect(offenders).toEqual([]);
  });
});

describe('the session-seam honesty enrichment is shared, not duplicated', () => {
  it('attaches the carried recovery values as the #56 unrepresentable surface', () => {
    expect(enrichWithSessionHonesty(baseResult, ['reed-switch']).unrepresentable).toEqual(['reed-switch']);
  });

  it('returns the result UNTOUCHED when there is nothing to attach (byte-identical artifacts)', () => {
    expect(enrichWithSessionHonesty(baseResult, [])).toBe(baseResult);
  });

  it('the CLI generation step routes through the same function', () => {
    expect(read('application/interview-session.ts')).toContain(
      'enrichWithSessionHonesty(result, priorInvalidTags)',
    );
  });

  it('the recovery wording escalates on a repeat rather than repeating itself', () => {
    const first = recoveryMessage(['reed-switch'], false);
    const repeat = recoveryMessage(['reed-switch'], true);
    expect(first).not.toBe(repeat);
    expect(repeat).toContain('I still');
  });
});
