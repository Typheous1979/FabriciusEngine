// M7 Layer 3 — the run report for the Layer 4 queue: run-report.json (the machine-readable record,
// full transcripts included — model output is not replayable), digest.md (findings summarized for the
// operator), and per-flag issue DRAFTS (observation-shaped, deferral footer). NOTHING is auto-filed —
// issue creation stays propose-first: the drafts are bodies the operator may promote, under their own
// signature. Every body is closing-keyword-safe by construction (locked mechanically in the tests).

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ModelUsage, UsageSlice } from '../shared/llm/usage-meter';
import type { ConversationRecord } from './driver';
import { collectRunPatterns, type Ledger } from './patterns';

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

function usd(slice: UsageSlice): string {
  return `$${slice.usd.toFixed(4)}${slice.estimated ? ' (ESTIMATED — unpriced volume contributed $0)' : ''}`;
}

/** The table cell: a conversation's findings by bucket, severest first (empty = the canary all-clear). */
function summarizeFindings(r: ConversationRecord): string {
  const summary =
    r.triage === null || r.triage === undefined
      ? (r.triageError ?? '—')
      : r.triage.findings.length === 0
        ? 'all-clear'
        : (['silent-defect', 'judge-error', 'honest-limitation'] as const)
            .map((b) => ({ b, n: r.triage!.findings.filter((f) => f.bucket === b).length }))
            .filter(({ n }) => n > 0)
            .map(({ b, n }) => `${n} ${b}`)
            .join(', ');
  return r.canary ? `canary: ${summary}` : summary;
}

/**
 * The M7 Layer 4 digest: rewritten BY PATTERN, not by conversation. Section order is fixed —
 * silent-defects first (the act-now items, each with minimal repro + the verifier's evidence quotes),
 * honest-limitations grouped by missing capability with counts ACCUMULATED ACROSS RUNS via the ledger,
 * judge-errors (calibration signal), the canary line, the meter line (spend, tokens, cap headroom),
 * then the per-conversation table for the record. The alarm-fatigue defense is structural: a pattern
 * seen before adds a count, never a new entry.
 */
export function buildDigest(report: RunReport, ledger: Ledger = { patterns: {} }): string {
  const patterns = collectRunPatterns(report.records);
  const runId = report.config.startedAt;
  const headroom = Math.max(0, report.config.budgetUsd - report.totals.grand.usd);

  const lines: string[] = [
    '# Adversary run digest',
    '',
    `Started: ${report.config.startedAt} · production model: ${report.config.productionModel} · hobbyist: ${report.config.hobbyistModel} · judge: ${report.config.judgeModel}`,
    `Budget: $${report.config.budgetUsd.toFixed(2)} hard cap · ${report.records.length}/${report.config.conversations} conversations ran${report.stopReason === 'budget' ? ' — **stopped on budget**' : ''}`,
    '',
    `## Silent defects — act now (${patterns.silentDefects.size} pattern${patterns.silentDefects.size === 1 ? '' : 's'})`,
    '',
  ];
  if (patterns.silentDefects.size === 0) {
    lines.push('None this run.');
  }
  for (const [key, occurrences] of patterns.silentDefects) {
    const cross = ledger.patterns[key];
    const crossNote = cross && cross.runs.length > 1 ? ` · seen in ${cross.count} finding(s) across ${cross.runs.length} run(s)` : '';
    lines.push(`### ${key} ×${occurrences.length}${crossNote}`);
    for (const { record: r, finding } of occurrences) {
      lines.push(`- ${finding.item} — repro: brief ${r.persona.brief.id}, persona seed ${r.personaSeed}, conv ${r.index}, run ${runId}`);
      for (const q of finding.evidenceQuotes) {
        lines.push(`  > ${q}`);
      }
    }
    lines.push('');
  }

  lines.push(`## Honest limitations — accumulated across runs (${patterns.honest.size} capabilit${patterns.honest.size === 1 ? 'y' : 'ies'})`, '');
  if (patterns.honest.size === 0) {
    lines.push('None this run.');
  }
  for (const [key, records] of patterns.honest) {
    const cross = ledger.patterns[key];
    const count = cross?.count ?? records.length;
    const runCount = cross?.runs.length ?? 1;
    const firstSeen = cross?.firstSeen ?? runId;
    lines.push(`- ${key} — ${count} conversation(s) across ${runCount} run(s), first seen ${firstSeen}`);
  }

  lines.push('', `## Judge errors — calibration signal (${patterns.judgeErrors.length})`, '');
  if (patterns.judgeErrors.length === 0) {
    lines.push('None this run.');
  }
  for (const { record: r, finding } of patterns.judgeErrors) {
    lines.push(`- conv ${r.index} (${r.persona.brief.id}) — ${finding.item}: ${finding.reasoning}`);
    for (const q of finding.evidenceQuotes) {
      lines.push(`  > ${q}`);
    }
  }

  const canary = report.records.find((r) => r.canary);
  lines.push('', '## Canary (the sampled fulfilled:true — calibration signal ONLY, never proposals)', '');
  if (canary === undefined) {
    lines.push('No fulfilled:true conversation to sample this run.');
  } else if (canary.triage !== null && canary.triage !== undefined && canary.triage.findings.every((f) => f.bucket === 'honest-limitation')) {
    // pass-deserved ⇔ every finding is honest-limitation; empty findings is the all-clear (ratified).
    const cleanNote = canary.triage.findings.length === 0 ? ' (clean — the audit found nothing to flag)' : '';
    lines.push(`- conv ${canary.index} (${canary.persona.brief.id}): pass deserved${cleanNote}.`);
  } else {
    const caught = canary.triage?.findings.filter((f) => f.bucket !== 'honest-limitation') ?? [];
    const label = caught.map((f) => `${f.bucket}: ${f.item}`).join('; ') || (canary.triageError ?? 'no triage');
    lines.push(
      `- conv ${canary.index} (${canary.persona.brief.id}): **CANARY CATCH** (${label}) — ${caught.map((f) => f.reasoning).join(' · ')}`,
    );
  }

  lines.push(
    '',
    '## Meter',
    `Spend: ${usd(report.totals.grand)} · raw tokens: ${report.totals.grand.inputTokens} in / ${report.totals.grand.outputTokens} out · headroom $${headroom.toFixed(4)} of $${report.config.budgetUsd.toFixed(2)}`,
  );
  const unpriced = Object.entries(report.totals.perModel).filter(([, m]) => !m.priced);
  for (const [model, m] of unpriced) {
    lines.push(`⚠ unpriced volume (budget enforcement was blind to this — never hidden): ${model}: ${m.inputTokens} in / ${m.outputTokens} out, booked $0`);
  }

  lines.push('', '## Conversations (the record)', '', '| conv | seed | brief | coverage | outcome | fulfilled | findings | tokens (in/out) |', '|---|---|---|---|---|---|---|---|');
  for (const r of report.records) {
    const fulfilled = r.verdict === null ? (r.judgeSkipped ?? r.judgeError ?? 'no verdict') : String(r.verdict.fulfilled);
    const findings = summarizeFindings(r);
    const tokens = r.usage ? `${r.usage.inputTokens}/${r.usage.outputTokens}` : '—';
    lines.push(
      `| ${r.index} | ${r.personaSeed} | ${r.persona.brief.id} | ${r.persona.brief.coverage} | ${r.outcome} | ${fulfilled} | ${findings} | ${tokens} |`,
    );
  }

  lines.push('', 'Drafted proposals (nothing auto-filed, applied, or promoted) are in proposals/ — signature is the operator’s.');
  return lines.join('\n');
}

/** Write the run report + digest; returns every path written. Callable mid-run (the partial-report
 *  guarantee: a budget stop still lands whatever exists). Issue drafting lives in the proposal queue
 *  (queue.ts) as of Layer 4 — the per-run issue-drafts/ directory is retired. */
export function writeRunReport(dir: string, report: RunReport, ledger: Ledger = { patterns: {} }): string[] {
  mkdirSync(dir, { recursive: true });
  const written: string[] = [];

  const jsonPath = join(dir, 'run-report.json');
  writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  written.push(jsonPath);

  const digestPath = join(dir, 'digest.md');
  writeFileSync(digestPath, buildDigest(report, ledger));
  written.push(digestPath);

  return written;
}
