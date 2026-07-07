// M7 Layer 4 — the pattern digest + runs-ledger. The alarm-fatigue defense is STRUCTURAL: the same
// pattern twice in one run is ONE entry with count 2; a pattern seen in prior runs accumulates
// ("gps — 5 conversations across 3 runs") via the ledger. Section order fixed: silent-defects (act now)
// -> honest-limitations (accumulated) -> judge-errors (calibration) -> canary -> meter (with headroom).

import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildDigest, type RunReport } from '../src/adversary/report';
import { readLedger, updateLedger, capabilityKeys, collectRunPatterns, allPatternOccurrences } from '../src/adversary/patterns';
import { buildPersona } from '../src/adversary/personas';
import type { ConversationRecord } from '../src/adversary/driver';
import { COVERAGE_HEADING, UNREPRESENTABLE_HEADING, UNREPRESENTABLE_SUFFIX } from '../src/presentation/honesty';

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

const GPS_RENDER = [
  'Bill of Materials',
  '  (no parts)',
  '',
  COVERAGE_HEADING,
  '  - sd-storage (function): no matching part category in the catalog',
  '',
  UNREPRESENTABLE_HEADING,
  `  - gps${UNREPRESENTABLE_SUFFIX}`,
].join('\n');

function report(records: ConversationRecord[]): RunReport {
  return {
    config: {
      startedAt: '2026-07-06T00:00:00.000Z',
      productionModel: 'm',
      hobbyistModel: 'm',
      judgeModel: 'm',
      budgetUsd: 2,
      conversations: records.length,
      maxUserTurns: 24,
      baseSeed: 1,
    },
    stopReason: 'complete',
    records,
    totals: { grand: { inputTokens: 1000, outputTokens: 200, usd: 0.5, estimated: false }, perModel: {} },
  };
}

describe('capabilityKeys — mechanical, from the renderer’s own formats', () => {
  it('parses coverage tokens, unrepresentable values, and remainder fields', () => {
    const r = rec(1, 1, {
      renderedArtifact: GPS_RENDER + '\n\nDeclared connections nothing in this list uses:\n  - 2 of 3 declared digitalIn connections: 3 declared; 1 attributed — 2 unattributed',
      failedExtractionValues: ['motor-dc'],
    });
    const keys = capabilityKeys(r);
    expect(keys).toContain('sd-storage');
    expect(keys).toContain('gps');
    expect(keys).toContain('motor-dc');
    expect(keys).toContain('unattributed:digitalIn');
  });

  it('normalizes mcu part/family coverage lines', () => {
    const r = rec(1, 1, {
      renderedArtifact: `${COVERAGE_HEADING}\n  - microcontroller part Arduino Uno: no exact match in the catalog\n  - microcontroller family other: no matching part in the catalog`,
    });
    const keys = capabilityKeys(r);
    expect(keys).toContain('mcu-part:Arduino Uno');
    expect(keys).toContain('mcu-family:other');
  });
});

describe('the ledger — a repeat adds a count, never a new entry', () => {
  it('accumulates across a simulated two-run history (the ratified test shape)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ledger-'));
    const path = join(dir, 'ledger.json');
    // night one: gps seen 3 times across two runs
    writeFileSync(
      path,
      JSON.stringify({ patterns: { gps: { count: 3, runs: ['run-a', 'run-b'], firstSeen: 'run-a', lastSeen: 'run-b' } } }),
    );
    const ledger = readLedger(path);
    updateLedger(ledger, ['gps', 'gps'], 'run-c', 'run-c'); // this run: two more gps conversations
    expect(ledger.patterns.gps.count).toBe(5);
    expect(ledger.patterns.gps.runs).toEqual(['run-a', 'run-b', 'run-c']); // run id deduped
    expect(ledger.patterns.gps.firstSeen).toBe('run-a'); // never rewritten

    const digest = buildDigest(report([rec(1, 1, { renderedArtifact: GPS_RENDER, triage: { findings: [{ bucket: 'honest-limitation', item: 'gps', reasoning: 'surfaced', evidenceQuotes: [] }] } })]), ledger);
    expect(digest).toContain('gps — 5 conversation(s) across 3 run(s), first seen run-a');
  });

  it('a corrupt ledger degrades to empty — never a crash', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ledger-'));
    const path = join(dir, 'ledger.json');
    writeFileSync(path, '{not json');
    expect(readLedger(path)).toEqual({ patterns: {} });
    expect(readLedger(join(dir, 'missing.json'))).toEqual({ patterns: {} });
  });
});

describe('buildDigest — pattern-first, fixed section order', () => {
  it('the same silent-defect pattern twice in one run is ONE entry with ×2', () => {
    const triage = { findings: [{ bucket: 'silent-defect' as const, item: 'reed switch', reasoning: 'hidden', evidenceQuotes: ['q1'] }] };
    const a = rec(1, 20260710, { triage }); // door-alarm brief
    const b = rec(2, 20260710, { triage });
    const digest = buildDigest(report([a, b]));
    const entries = digest.match(/### door-alarm:silent-defect/g) ?? [];
    expect(entries).toHaveLength(1); // one entry...
    expect(digest).toContain('door-alarm:silent-defect ×2'); // ...count 2
    expect(digest).toContain('> q1'); // evidence quotes ride along
  });

  // Increment A — findings are the unit: TWO silent-defect findings inside ONE conversation still make
  // one pattern entry with count 2 (the conv-4 class, aggregated correctly instead of swallowed).
  it('two silent-defect findings in ONE conversation = one entry, count 2', () => {
    const a = rec(1, 20260710, {
      triage: {
        findings: [
          { bucket: 'silent-defect', item: 'reed switch', reasoning: 'hidden', evidenceQuotes: ['q-reed'] },
          { bucket: 'judge-error', item: 'the buzzer claim', reasoning: 'contradicted', evidenceQuotes: ['q-judge'] },
          { bucket: 'silent-defect', item: 'battery holder', reasoning: 'also hidden', evidenceQuotes: ['q-holder'] },
        ],
      },
    });
    const digest = buildDigest(report([a]));
    expect(digest).toContain('door-alarm:silent-defect ×2'); // both findings counted...
    expect((digest.match(/### door-alarm:silent-defect/g) ?? [])).toHaveLength(1); // ...one entry
    expect(digest).toContain('> q-reed');
    expect(digest).toContain('> q-holder');
    expect(digest).toContain('## Judge errors — calibration signal (1)'); // the mixed carry, both signals
    expect(allPatternOccurrences(collectRunPatterns([a])).filter((k) => k === 'door-alarm:silent-defect')).toHaveLength(2);
  });

  it('silent-defects precede honest-limitations precede judge-errors; the meter carries headroom', () => {
    const digest = buildDigest(report([rec(1, 1, { triage: { findings: [{ bucket: 'judge-error', item: 'the verdict', reasoning: 'contradiction', evidenceQuotes: ['the verdict text'] }] } })]));
    const silent = digest.indexOf('## Silent defects');
    const honest = digest.indexOf('## Honest limitations');
    const judge = digest.indexOf('## Judge errors');
    const meter = digest.indexOf('## Meter');
    expect(silent).toBeGreaterThan(-1);
    expect(honest).toBeGreaterThan(silent);
    expect(judge).toBeGreaterThan(honest);
    expect(meter).toBeGreaterThan(judge);
    expect(digest).toContain('headroom $1.5000 of $2.00');
    expect(digest).toContain('> the verdict text'); // judge-errors quote the contradiction
  });

  it('the canary line: pass-deserved vs CANARY CATCH — and canary patterns never join the sections', () => {
    const catchRec = rec(3, 1, {
      verdict: { fulfilled: true, discrepancies: [] },
      canary: true,
      renderedArtifact: GPS_RENDER, // capability surfaces that must NOT accumulate (calibration only)
      triage: { findings: [{ bucket: 'judge-error' as const, item: 'the pass itself', reasoning: 'a rubber-stamp', evidenceQuotes: [] }] },
    });
    const digest = buildDigest(report([catchRec]));
    expect(digest).toContain('CANARY CATCH');
    expect(digest).not.toContain('gps — '); // the canary’s surfaces stay out of the accumulation
    const passRec = { ...catchRec, triage: { findings: [{ bucket: 'honest-limitation' as const, item: 'declared gap', reasoning: 'sound', evidenceQuotes: [] }] } };
    expect(buildDigest(report([passRec]))).toContain('pass deserved');
    // Increment A (ratified): empty findings is the canary ALL-CLEAR — a deserved pass with nothing found.
    const cleanRec = { ...catchRec, triage: { findings: [] } };
    const cleanDigest = buildDigest(report([cleanRec]));
    expect(cleanDigest).toContain('pass deserved (clean — the audit found nothing to flag)');
  });
});

describe('allPatternOccurrences — what the ledger books per run', () => {
  it('one occurrence per record per key, canary excluded', () => {
    const triage = { findings: [{ bucket: 'silent-defect' as const, item: 'reed switch', reasoning: 'r', evidenceQuotes: [] }] };
    const a = rec(1, 20260710, { triage, renderedArtifact: GPS_RENDER });
    const canary = rec(2, 1, { canary: true, renderedArtifact: GPS_RENDER, verdict: { fulfilled: true, discrepancies: [] } });
    const occ = allPatternOccurrences(collectRunPatterns([a, canary]));
    expect(occ).toContain('door-alarm:silent-defect');
    expect(occ.filter((k) => k === 'gps')).toHaveLength(1); // from a only — the canary contributes nothing
  });
});
