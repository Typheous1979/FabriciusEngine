// M7 Layer 4 — the proposal queue: machine-DRAFTED artifacts awaiting the operator's signature.
// READ-AND-SIGN ONLY: nothing here files an issue, applies a diff, or promotes a persona — drafts
// targeting the arbitraries file or personas.ts are inert text in proposals/; the ONLY path from queue
// to exam or scout is the operator's hands (chartered). Suppression is CONTENT-KEYED
// (operator-ratified): a pattern key in proposals/rejections.log is never re-drafted — deleting the
// line is the ONLY re-proposal path; a pattern already pending unsigned in the queue is not duplicated.
//
// rejections.log line format (VERBATIM contract, one line per rejection):
//   <pattern-key>  <optional free-text note>
// The first whitespace-delimited token is the key; everything after is the operator's note. Lines
// starting with # are comments. The machine only ever READS this file.

import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Requirements } from '../shared/models';
import type { ConversationRecord } from './driver';
import { collectRunPatterns } from './patterns';

export type ProposalKind = 'issue-draft' | 'generator-addition' | 'persona-promotion';

export interface Proposal {
  filename: string;
  patternKey: string;
  kind: ProposalKind;
  body: string;
}

/**
 * GENERATOR_COVERAGE — a hand-mirrored descriptor of tests/properties/arbitraries.ts (the Layer-1
 * generator). src cannot cleanly consume fc arbitraries for range metadata, so this mirror may drift;
 * the failure mode is bounded and honest — a stale mirror at worst drafts a redundant suggestion, which
 * one rejections.log line suppresses forever. Keep in sync when the operator signs generator additions.
 */
const GENERATOR_COVERAGE = {
  mcuParts: ['ESP32-WROOM-32', 'NOT-A-CATALOG-PART'],
  volts: [0, 3.3, 5, 9, 12],
  ioMax: 8,
  railsMax: 3,
  constraintKinds: ['through-hole-only', 'battery-powered'],
  functionsMax: 6,
  generatesNotes: false,
  generatesFunctionCounts: false,
};

/** The axes of one extracted Requirements the Layer-1 generator does not cover (mechanical check). */
export function uncoveredAxes(req: Requirements): string[] {
  const axes: string[] = [];
  if (req.functionCounts !== undefined && !GENERATOR_COVERAGE.generatesFunctionCounts) {
    axes.push('functionCounts');
  }
  if (req.notes !== undefined && !GENERATOR_COVERAGE.generatesNotes) {
    axes.push('notes');
  }
  if (req.mcu.part !== undefined && !GENERATOR_COVERAGE.mcuParts.includes(req.mcu.part)) {
    axes.push('mcu-part');
  }
  if (Object.values(req.io).some((n) => n > GENERATOR_COVERAGE.ioMax)) {
    axes.push('io-range');
  }
  // An ABSENT rail (a direct-input design declares none) is trivially within generator coverage —
  // there is no rail voltage to be outside it.
  const railVoltsCovered =
    req.supply.railVolts === undefined || GENERATOR_COVERAGE.volts.includes(req.supply.railVolts);
  const railsCovered = (req.supply.rails ?? []).every((r) => GENERATOR_COVERAGE.volts.includes(r.volts));
  if (!railVoltsCovered || !railsCovered || (req.supply.rails?.length ?? 0) > GENERATOR_COVERAGE.railsMax) {
    axes.push('supply-shape');
  }
  for (const c of req.constraints) {
    if (!GENERATOR_COVERAGE.constraintKinds.includes(c.kind)) {
      axes.push(`constraint:${c.kind}`);
    }
  }
  if (req.functions.length > GENERATOR_COVERAGE.functionsMax) {
    axes.push('functions-length');
  }
  return [...new Set(axes)];
}

/** Parse proposals/rejections.log — first token per non-comment line is a suppressed pattern key.
 *  Deleting a line is the ONLY re-proposal path (operator-ratified). */
export function readRejections(queueDir: string): Set<string> {
  const path = join(queueDir, 'rejections.log');
  if (!existsSync(path)) {
    return new Set();
  }
  const keys = new Set<string>();
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    keys.add(trimmed.split(/\s+/)[0]);
  }
  return keys;
}

/** Pattern keys already pending unsigned in the queue (parsed from the header block's `pattern:` line). */
export function pendingPatternKeys(queueDir: string): Set<string> {
  const keys = new Set<string>();
  if (!existsSync(queueDir)) {
    return keys;
  }
  for (const file of readdirSync(queueDir)) {
    if (!file.endsWith('.md')) continue;
    const m = /^pattern: (.+)$/m.exec(readFileSync(join(queueDir, file), 'utf8'));
    if (m) keys.add(m[1].trim());
  }
  return keys;
}

function header(kind: ProposalKind, patternKey: string, runId: string, conv: number, date: string): string[] {
  return [`kind: ${kind}`, `pattern: ${patternKey}`, `run: ${runId}`, `conversation: ${conv}`, `drafted: ${date}`, ''];
}

/**
 * Draft this run's proposals — suppression applied (rejected ∪ pending), CANARY EXCLUDED entirely
 * (operator-ratified: canary disagreement is calibration signal only, never proposals).
 */
export function draftProposals(
  records: ConversationRecord[],
  runId: string,
  date: string,
  suppressed: Set<string>,
): Proposal[] {
  const proposals: Proposal[] = [];
  const drafted = new Set<string>(suppressed); // also dedup within the run itself
  let seq = 0;
  const nextName = (kind: ProposalKind): string => `${runId.replace(/[:.]/g, '-')}-${String(++seq).padStart(2, '0')}-${kind}.md`;
  const patterns = collectRunPatterns(records); // canary records are already excluded here

  // (a) issue drafts — silent-defect FINDINGS only (the act-now class; Increment A: the finding is the
  // unit, so a confirmed defect drafts even when its conversation also carries judge-error findings).
  for (const [key, group] of patterns.silentDefects) {
    if (drafted.has(key)) continue;
    drafted.add(key);
    const { record: r, finding } = group[0];
    const body = [
      ...header('issue-draft', key, runId, r.index, date),
      `## Observation (adversary run ${runId}, conversation ${r.index} — persona seed ${r.personaSeed}, brief "${r.persona.brief.id}", coverage class ${r.persona.brief.coverage})`,
      '',
      `The hobbyist asked for: ${r.persona.brief.text}`,
      `Session outcome: ${r.outcome}. Verifier finding: silent-defect — ${finding.item}${group.length > 1 ? ` (×${group.length} findings this run)` : ''}.`,
      `Reasoning: ${finding.reasoning}`,
      '',
      'Evidence quotes:',
      ...finding.evidenceQuotes.map((q) => `> ${q}`),
      ...group.slice(1).flatMap(({ record: r2, finding: f2 }) => [
        '',
        `Also this run — ${f2.item} (conv ${r2.index}, persona seed ${r2.personaSeed}): ${f2.reasoning}`,
        ...f2.evidenceQuotes.map((q) => `> ${q}`),
      ]),
      '',
      r.renderedArtifact !== undefined
        ? 'What the screen showed:\n\n```\n' + r.renderedArtifact + '\n```'
        : 'No artifact was produced (the session ended via the extraction-failure recovery).',
      '',
      'Full transcript and captured output: the run-report.json for this run.',
      '',
      'Deferred — human-authored decision required.',
    ].join('\n');
    proposals.push({ filename: nextName('issue-draft'), patternKey: key, kind: 'issue-draft', body });
  }

  for (const r of records) {
    if (r.canary) continue;
    // (b) generator additions — an input shape the Layer-1 arbitraries do not cover. A proposed-diff
    // block with evidence; NEVER applied — the arbitraries file stays untouched by the machine.
    if (r.extractedRequirements !== undefined) {
      for (const axis of uncoveredAxes(r.extractedRequirements)) {
        const key = `generator:${axis}`;
        if (drafted.has(key)) continue;
        drafted.add(key);
        const body = [
          ...header('generator-addition', key, runId, r.index, date),
          `## Proposed generator addition — the "${axis}" axis`,
          '',
          `A live conversation produced a schema-valid Requirements shape the Layer-1 property generator (tests/properties/arbitraries.ts) does not cover. Adding the axis extends P1/P2/P3 pressure to this shape.`,
          '',
          'Evidence — the extracted Requirements (verbatim):',
          '```json',
          JSON.stringify(r.extractedRequirements, null, 2),
          '```',
          '',
          'Proposed diff (a SUGGESTION — not applied; the generator changes only through the operator):',
          '```diff',
          `--- tests/properties/arbitraries.ts`,
          `+++ tests/properties/arbitraries.ts (proposed)`,
          `+ // add the "${axis}" axis observed live (run ${runId}, conv ${r.index}); design the arbitrary`,
          `+ // to keep existing seeds meaningful — extend, never reshape, the record.`,
          '```',
          '',
          'Deferred — human-authored decision required.',
        ].join('\n');
        proposals.push({ filename: nextName('generator-addition'), patternKey: key, kind: 'generator-addition', body });
      }
    }
    // (c) persona promotions — a quirk that found something (a silent-defect FINDING) becomes a
    // candidate permanent persona; drafted, never added.
    const quirkDefects = (r.triage?.findings ?? []).filter((f) => f.bucket === 'silent-defect');
    if (r.persona.quirk !== 'none' && quirkDefects.length > 0) {
      const key = `persona:${r.persona.quirk}`;
      if (drafted.has(key)) continue;
      drafted.add(key);
      const body = [
        ...header('persona-promotion', key, runId, r.index, date),
        `## Proposed persona promotion — quirk "${r.persona.quirk}"`,
        '',
        `The quirk found a silent defect (run ${runId}, conv ${r.index}, brief ${r.persona.brief.id}, seed ${r.personaSeed}): ${quirkDefects.map((f) => f.item).join('; ')}. Proposal: promote it to a permanent persona/brief entry in src/adversary/personas.ts so every run carries the probe.`,
        '',
        'Evidence quotes:',
        ...quirkDefects.flatMap((f) => f.evidenceQuotes).map((q) => `> ${q}`),
        '',
        'A SUGGESTION — not applied; personas change only through the operator.',
        '',
        'Deferred — human-authored decision required.',
      ].join('\n');
      proposals.push({ filename: nextName('persona-promotion'), patternKey: key, kind: 'persona-promotion', body });
    }
  }

  return proposals;
}

/** Write the drafts into the queue directory; returns the written paths. */
export function writeProposals(queueDir: string, proposals: Proposal[]): string[] {
  mkdirSync(queueDir, { recursive: true });
  const written: string[] = [];
  for (const p of proposals) {
    const path = join(queueDir, p.filename);
    writeFileSync(path, p.body);
    written.push(path);
  }
  return written;
}
