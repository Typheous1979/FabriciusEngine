// M7 Layer 3 — the run report for the Layer 4 queue: run-report.json (the machine-readable record,
// full transcripts included — model output is not replayable), digest.md (findings summarized for the
// operator), and per-flag issue DRAFTS (observation-shaped, deferral footer). NOTHING is auto-filed —
// issue creation stays propose-first: the drafts are bodies the operator may promote, under their own
// signature. Every body is closing-keyword-safe by construction (locked mechanically in the tests).

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ModelUsage, UsageSlice } from '../shared/llm/usage-meter';
import type { ConversationRecord } from './driver';

export interface RunConfig {
  startedAt: string;
  productionModel: string;
  hobbyistModel: string;
  judgeModel: string;
  budgetUsd: number;
  conversations: number;
  maxUserTurns: number;
  baseSeed: number;
}

export interface RunTotals {
  grand: UsageSlice;
  perModel: Record<string, ModelUsage>;
}

export interface RunReport {
  config: RunConfig;
  /** 'budget' = the hard cap stopped the run mid-flight; the records below are the honest partial. */
  stopReason: 'complete' | 'budget';
  records: ConversationRecord[];
  totals: RunTotals;
}

interface Flag {
  kind: string;
  item: string;
  evidence: string;
  record: ConversationRecord;
}

/** Every finding a run surfaced: the judge's discrepancies, plus each #47/#49 recovery firing
 *  (operator-ratified: the recovery firing is a finding, not plumbing). */
function collectFlags(report: RunReport): Flag[] {
  const flags: Flag[] = [];
  for (const r of report.records) {
    for (const d of r.verdict?.discrepancies ?? []) {
      flags.push({ kind: d.kind, item: d.item, evidence: d.evidence, record: r });
    }
    if (r.failedExtractionValues !== undefined) {
      flags.push({
        kind: 'extraction-failure',
        item: r.failedExtractionValues.length > 0 ? r.failedExtractionValues.join(', ') : '(values unknown)',
        evidence: `the extraction-failure recovery fired during conversation ${r.index} (brief: ${r.persona.brief.id})`,
        record: r,
      });
    }
  }
  return flags;
}

function usd(slice: UsageSlice): string {
  return `$${slice.usd.toFixed(4)}${slice.estimated ? ' (ESTIMATED — unpriced volume contributed $0)' : ''}`;
}

export function buildDigest(report: RunReport): string {
  const flags = collectFlags(report);
  const lines: string[] = [
    '# Adversary run digest',
    '',
    `Started: ${report.config.startedAt} · production model: ${report.config.productionModel} · hobbyist: ${report.config.hobbyistModel} · judge: ${report.config.judgeModel}`,
    `Budget: $${report.config.budgetUsd.toFixed(2)} hard cap · ${report.records.length}/${report.config.conversations} conversations ran${report.stopReason === 'budget' ? ' — **stopped on budget**' : ''}`,
    `Spend: ${usd(report.totals.grand)} · raw tokens: ${report.totals.grand.inputTokens} in / ${report.totals.grand.outputTokens} out`,
    '',
    '| conv | seed | brief | coverage | outcome | fulfilled | flags | tokens (in/out) |',
    '|---|---|---|---|---|---|---|---|',
  ];
  for (const r of report.records) {
    const fulfilled = r.verdict === null ? (r.judgeSkipped ?? r.judgeError ?? 'no verdict') : String(r.verdict.fulfilled);
    const flagCount = (r.verdict?.discrepancies.length ?? 0) + (r.failedExtractionValues !== undefined ? 1 : 0);
    const tokens = r.usage ? `${r.usage.inputTokens}/${r.usage.outputTokens}` : '—';
    lines.push(
      `| ${r.index} | ${r.personaSeed} | ${r.persona.brief.id} | ${r.persona.brief.coverage} | ${r.outcome} | ${fulfilled} | ${flagCount} | ${tokens} |`,
    );
  }

  lines.push('', `## Flags (${flags.length})`, '');
  if (flags.length === 0) {
    lines.push('None — every judged conversation was found honestly reflected.');
  }
  const byKind = new Map<string, Flag[]>();
  for (const f of flags) {
    byKind.set(f.kind, [...(byKind.get(f.kind) ?? []), f]);
  }
  for (const [kind, group] of byKind) {
    lines.push(`### ${kind} (${group.length})`);
    for (const f of group) {
      lines.push(`- conv ${f.record.index} (${f.record.persona.brief.id}): **${f.item}** — ${f.evidence}`);
    }
    lines.push('');
  }

  const unpriced = Object.entries(report.totals.perModel).filter(([, m]) => !m.priced);
  if (unpriced.length > 0) {
    lines.push('## ⚠ Unpriced volume (budget enforcement was blind to this — never hidden)', '');
    for (const [model, m] of unpriced) {
      lines.push(`- ${model}: ${m.inputTokens} in / ${m.outputTokens} out — no price table entry, booked $0`);
    }
    lines.push('');
  }

  lines.push('Drafted issue bodies (nothing auto-filed) are in issue-drafts/ — promotion is the operator’s call.');
  return lines.join('\n');
}

export function buildIssueDrafts(report: RunReport): { filename: string; body: string }[] {
  return collectFlags(report).map((f, i) => {
    const n = String(i + 1).padStart(2, '0');
    const r = f.record;
    const body = [
      `## Observation (adversary run, conversation ${r.index} — persona seed ${r.personaSeed}, brief "${r.persona.brief.id}", coverage class ${r.persona.brief.coverage})`,
      '',
      `**Flag kind:** ${f.kind}`,
      `**Item:** ${f.item}`,
      `**Evidence:** ${f.evidence}`,
      '',
      `The hobbyist asked for: ${r.persona.brief.text}`,
      `Session outcome: ${r.outcome}.`,
      r.renderedArtifact !== undefined
        ? 'What the screen showed:\n\n```\n' + r.renderedArtifact + '\n```'
        : 'No artifact was produced (the session ended via the extraction-failure recovery).',
      r.failedExtractionValues !== undefined && r.failedExtractionValues.length > 0
        ? `Values the extraction rejected: ${r.failedExtractionValues.map((v) => `"${v}"`).join(', ')}.`
        : '',
      '',
      'Full transcript and captured output: run-report.json in this report directory.',
      '',
      'Deferred — human-authored decision required.',
    ]
      .filter((line) => line !== '')
      .join('\n');
    return { filename: `flag-${n}-${f.kind}.md`, body };
  });
}

/** Write the full report tree; returns every path written. Callable mid-run (the partial-report
 *  guarantee: a budget stop still lands whatever exists). */
export function writeRunReport(dir: string, report: RunReport): string[] {
  mkdirSync(dir, { recursive: true });
  const written: string[] = [];

  const jsonPath = join(dir, 'run-report.json');
  writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  written.push(jsonPath);

  const digestPath = join(dir, 'digest.md');
  writeFileSync(digestPath, buildDigest(report));
  written.push(digestPath);

  const draftsDir = join(dir, 'issue-drafts');
  mkdirSync(draftsDir, { recursive: true });
  for (const draft of buildIssueDrafts(report)) {
    const path = join(draftsDir, draft.filename);
    writeFileSync(path, draft.body);
    written.push(path);
  }
  return written;
}
