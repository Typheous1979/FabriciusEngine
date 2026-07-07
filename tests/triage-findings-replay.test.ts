// Increment A (M7) — the deterministic replay over the FIRST attended run's stored record. Conv 4
// (night-light, seed 20260708) is the conversation whose verifier-confirmed silent defect (the AA
// battery holder) the single conversation-level bucket swallowed: bucket judge-error → the headline
// read "0 patterns", the queue drafted nothing, the ledger booked nothing. The fixture carries the
// record verbatim with its triage re-expressed as per-discrepancy findings — buckets RATIFIED by the
// operator against the rendered screen (ruling recorded on #64, 2026-07-06): D1 judge-error (the
// omission list flags the substitution, the BOM names the actual board) with the verifier's prose
// verbatim; D2 silent-defect (a structural-check line is NOT novice-legible disclosure — the operator
// ruling OVERRODE the run-1 verifier's honest-limitation lean; hardware-damage class) with the ruling
// as reasoning and the original quotes verbatim; D3 silent-defect (confirmed) verbatim. No LLM, no
// network, CI-hermetic: the fixture is committed because reports/ is gitignored.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { collectRunPatterns } from '../src/adversary/patterns';
import { buildDigest, type RunReport } from '../src/adversary/report';
import { draftProposals } from '../src/adversary/queue';
import type { ConversationRecord } from '../src/adversary/driver';

const conv4 = JSON.parse(
  readFileSync(join(process.cwd(), 'tests/fixtures/adversary/conv4-night-light-2026-07-06.json'), 'utf8'),
) as ConversationRecord;

const RUN_ID = '2026-07-06T03:10:28.259Z';

function reportOf(records: ConversationRecord[]): RunReport {
  return {
    config: {
      startedAt: RUN_ID,
      productionModel: 'claude-haiku-4-5-20251001',
      hobbyistModel: 'claude-haiku-4-5-20251001',
      judgeModel: 'claude-sonnet-4-6',
      budgetUsd: 2,
      conversations: records.length,
      maxUserTurns: 24,
      baseSeed: 20260705,
    },
    stopReason: 'complete',
    records,
    totals: { grand: { inputTokens: 38399, outputTokens: 3649, usd: 0.085008, estimated: false }, perModel: {} },
  };
}

describe('conv-4 replay — the swallowed silent defect reaches every mechanical surface', () => {
  it('BOTH ratified silent-defect findings land in silentDefects (the headline/ledger/queue gate)', () => {
    const patterns = collectRunPatterns([conv4]);
    const occurrences = patterns.silentDefects.get('night-light:silent-defect');
    expect(occurrences).toBeDefined();
    expect(occurrences!.length).toBe(2); // D2 (power mismatch, hardware-damage class) + D3 (battery holder)
    expect(occurrences!.map((o) => o.finding.item)).toEqual([
      'ARDUINO-UNO-R3 supply voltage vs. 3V rail',
      'AA battery holder (2× AA)',
    ]);
    expect(occurrences![0].record.index).toBe(4);
  });

  it('the digest headline counts them — never again "0 patterns" over a confirmed defect', () => {
    const digest = buildDigest(reportOf([conv4]));
    expect(digest).toContain('## Silent defects — act now (1 pattern)'); // one pattern (same brief)...
    expect(digest).toContain('night-light:silent-defect ×2'); // ...carrying both findings
    // the findings' own evidence rides in the entries — the transcript promises, verbatim
    expect(digest).toContain("I'll plan for a simple two-AA battery holder as your power source");
    expect(digest).toContain("ARDUINO-UNO-R3: 5V vs rail(s) 3V");
  });

  it('the queue drafts an issue for them (eligibility)', () => {
    const proposals = draftProposals([conv4], RUN_ID, RUN_ID, new Set());
    const issue = proposals.filter((p) => p.kind === 'issue-draft');
    expect(issue.length).toBe(1); // same pattern key -> one draft carrying both findings
    expect(issue[0].patternKey).toBe('night-light:silent-defect');
    expect(issue[0].body).toContain('ARDUINO-UNO-R3 supply voltage vs. 3V rail');
    expect(issue[0].body).toContain('AA battery holder');
    expect(issue[0].body).toContain('Deferred — human-authored decision required.');
  });

  it('the SAME conversation still carries its judge-error calibration signal (mixed-carry)', () => {
    const patterns = collectRunPatterns([conv4]);
    expect(patterns.judgeErrors.length).toBe(1); // D1 (Nano substitution) — D2 shifted to silent-defect by the operator ruling
    expect(patterns.judgeErrors.map((o) => o.finding.item)).toEqual(['Arduino Nano (microcontroller)']);
    const digest = buildDigest(reportOf([conv4]));
    expect(digest).toContain('## Judge errors — calibration signal (1)');
  });
});

describe('clean canary — the all-clear representation (empty findings, canary-scoped)', () => {
  it('a canary with zero findings renders as a deserved pass, and feeds nothing', () => {
    const clean: ConversationRecord = {
      ...conv4,
      index: 5,
      verdict: { fulfilled: true, discrepancies: [] },
      triage: { findings: [] },
      canary: true,
    };
    const digest = buildDigest(reportOf([clean]));
    expect(digest).toContain('pass deserved');
    expect(digest).toContain('## Silent defects — act now (0 patterns)');
    expect(draftProposals([clean], RUN_ID, RUN_ID, new Set()).filter((p) => p.kind === 'issue-draft')).toEqual([]);
  });
});
