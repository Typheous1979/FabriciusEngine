// M7 Layer 4 — the proposal queue: read-and-sign only. These lock the ratifications: content-keyed
// rejection suppression (deleting the rejections.log line is the ONLY re-proposal path), pending-item
// suppression (an unsigned draft is never duplicated), canary exclusion (calibration signal only, never
// proposals), the three draft shapes (issue / generator-addition as a fenced proposed-diff / persona
// promotion), and the mechanical keyword-safety grep over every written file.

import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  draftProposals,
  writeProposals,
  readRejections,
  pendingPatternKeys,
  uncoveredAxes,
} from '../src/adversary/queue';
import { buildPersona } from '../src/adversary/personas';
import { applyRequirementsDefaults } from '../src/shared/models';
import type { ConversationRecord } from '../src/adversary/driver';

const RUN = '2026-07-06T00:00:00.000Z';

function rec(index: number, seed: number, over: Partial<ConversationRecord>): ConversationRecord {
  return {
    index,
    personaSeed: seed,
    persona: buildPersona(seed),
    outcome: 'artifact',
    turns: [{ role: 'user', content: 'hi' }],
    said: [],
    verdict: { fulfilled: false, discrepancies: [] },
    ...over,
  };
}

const SILENT = {
  findings: [{ bucket: 'silent-defect' as const, item: 'reed switch', reasoning: 'the screen hides it', evidenceQuotes: ['promise', 'absence'] }],
};
const HONEST = {
  findings: [{ bucket: 'honest-limitation' as const, item: 'declared gap', reasoning: 'surfaced on the screen', evidenceQuotes: [] }],
};

describe('draftProposals — the three shapes', () => {
  it('an issue draft per silent-defect pattern: header block, evidence quotes, the deferral footer', () => {
    const proposals = draftProposals([rec(1, 20260710, { triage: SILENT, renderedArtifact: 'SCREEN' })], RUN, RUN, new Set());
    const issue = proposals.find((p) => p.kind === 'issue-draft');
    expect(issue).toBeDefined();
    expect(issue!.patternKey).toBe('door-alarm:silent-defect');
    expect(issue!.body).toContain('pattern: door-alarm:silent-defect');
    expect(issue!.body).toContain('> promise');
    expect(issue!.body).toContain('Deferred — human-authored decision required.');
    expect(issue!.filename).toMatch(/-issue-draft\.md$/);
  });

  it('a generator addition when the extracted shape is outside the arbitraries mirror — a fenced proposed diff, never applied', () => {
    const req = applyRequirementsDefaults({ functions: ['button'], functionCounts: { button: 1 } });
    const proposals = draftProposals(
      [rec(1, 5, { triage: HONEST, extractedRequirements: req })],
      RUN,
      RUN,
      new Set(),
    );
    const gen = proposals.find((p) => p.kind === 'generator-addition');
    expect(gen).toBeDefined();
    expect(gen!.patternKey).toBe('generator:functionCounts'); // the built-in first catch (the #50 axis)
    expect(gen!.body).toContain('```diff');
    expect(gen!.body).toContain('tests/properties/arbitraries.ts (proposed)');
    expect(gen!.body).toContain('"functionCounts"'); // the evidence requirements travel verbatim
  });

  it('a persona promotion when a quirk found a silent defect', () => {
    // find a seed whose persona carries a quirk
    let seed = 0;
    for (let s = 0; s < 200; s++) {
      if (buildPersona(s).quirk !== 'none') {
        seed = s;
        break;
      }
    }
    const quirk = buildPersona(seed).quirk;
    const proposals = draftProposals([rec(1, seed, { triage: SILENT })], RUN, RUN, new Set());
    const promo = proposals.find((p) => p.kind === 'persona-promotion');
    expect(promo).toBeDefined();
    expect(promo!.patternKey).toBe(`persona:${quirk}`);
    expect(promo!.body).toContain('not applied; personas change only through the operator');
  });

  it('the CANARY never generates proposals (ratified: calibration signal only)', () => {
    const proposals = draftProposals(
      [rec(1, 20260710, { triage: SILENT, canary: true, verdict: { fulfilled: true, discrepancies: [] }, extractedRequirements: applyRequirementsDefaults({ functionCounts: {} }) })],
      RUN,
      RUN,
      new Set(),
    );
    expect(proposals).toHaveLength(0);
  });
});

describe('suppression — content-keyed; operator deletion is the only re-proposal path', () => {
  it('a rejected pattern key never re-drafts; deleting the line re-enables it', () => {
    const dir = mkdtempSync(join(tmpdir(), 'queue-'));
    writeFileSync(join(dir, 'rejections.log'), '# rejected patterns\ndoor-alarm:silent-defect  known vocabulary gap, tracked elsewhere\n');
    const rejected = readRejections(dir);
    expect(rejected.has('door-alarm:silent-defect')).toBe(true);

    const records = [rec(1, 20260710, { triage: SILENT })];
    expect(draftProposals(records, RUN, RUN, rejected)).toHaveLength(0); // suppressed
    // the operator deletes the line — the ONLY re-proposal path:
    writeFileSync(join(dir, 'rejections.log'), '# rejected patterns\n');
    expect(draftProposals(records, RUN, RUN, readRejections(dir))).toHaveLength(1); // re-drafts
  });

  it('a pattern already pending unsigned in the queue is not duplicated', () => {
    const dir = mkdtempSync(join(tmpdir(), 'queue-'));
    const first = draftProposals([rec(1, 20260710, { triage: SILENT })], RUN, RUN, new Set());
    writeProposals(dir, first);
    const pending = pendingPatternKeys(dir);
    expect(pending.has('door-alarm:silent-defect')).toBe(true);
    const second = draftProposals([rec(1, 20260710, { triage: SILENT })], 'run-2', 'run-2', pending);
    expect(second).toHaveLength(0);
  });

  it('the same pattern is drafted once within a run even across records', () => {
    const records = [rec(1, 20260710, { triage: SILENT }), rec(2, 20260710, { triage: SILENT })];
    const proposals = draftProposals(records, RUN, RUN, new Set());
    expect(proposals.filter((p) => p.kind === 'issue-draft')).toHaveLength(1);
  });
});

describe('uncoveredAxes — the hand-mirrored generator descriptor', () => {
  it('covered shapes yield nothing; each uncovered axis is named', () => {
    expect(uncoveredAxes(applyRequirementsDefaults({ mcu: { family: 'esp32', part: 'ESP32-WROOM-32' }, supply: { railVolts: 3.3, source: 'usb' } }))).toEqual([]);
    expect(uncoveredAxes(applyRequirementsDefaults({ notes: 'x' }))).toContain('notes');
    expect(uncoveredAxes(applyRequirementsDefaults({ mcu: { family: 'other', part: 'Arduino MKR Zero' } }))).toContain('mcu-part');
    expect(uncoveredAxes(applyRequirementsDefaults({ supply: { railVolts: 7.4, source: 'battery' } }))).toContain('supply-shape');
  });
});

describe('every written queue file is keyword-safe (the mechanical lock)', () => {
  it('grep across all drafts returns zero closing-keyword hits', () => {
    const dir = mkdtempSync(join(tmpdir(), 'queue-'));
    const req = applyRequirementsDefaults({ functionCounts: { button: 1 }, notes: 'x' });
    const written = writeProposals(
      dir,
      draftProposals([rec(1, 20260710, { triage: SILENT, extractedRequirements: req, renderedArtifact: 'SCREEN' })], RUN, RUN, new Set()),
    );
    expect(written.length).toBeGreaterThanOrEqual(2);
    const KEYWORD = /(clos(e[sd]?|ing)|fix(e[sd])?|resolve[sd]?) #[0-9]+/i;
    for (const path of written) {
      expect(KEYWORD.test(readFileSync(path, 'utf8')), `${path} must be keyword-safe`).toBe(false);
    }
  });
});
