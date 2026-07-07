// M7 Layer 4 — pattern keys + the runs-ledger. The alarm-fatigue defense is STRUCTURAL: a pattern seen
// before adds a count, never a new entry — so the keys must be MECHANICAL and stable across runs (never
// LLM-derived). Key derivation, in preference order (operator-ratified):
//   - a coverage-line request token from the rendered artifact ("motor-dc", "sd-storage",
//     "microcontroller part X" -> "mcu-part:X", family -> "mcu-family:F");
//   - an unrepresentable / failed-extraction value verbatim (mechanical post-#56);
//   - an attribution-remainder field ("unattributed:<field>", the #50 lines);
//   - the fallback "<brief.id>:<bucket>" (also the ONLY key form for silent-defect and judge-error
//     patterns — the brief is the reproducible probe; specifics live in the evidence quotes).
// The ledger lives at reports/adversary/ledger.json — inside the existing reports/* ignore, ephemeral by
// default like every run artifact; a missing or corrupt ledger degrades to empty, never a crash.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { COVERAGE_HEADING, UNREPRESENTABLE_HEADING, UNREPRESENTABLE_SUFFIX } from '../presentation/honesty';
import type { TriageFinding } from '../shared/models';
import type { ConversationRecord } from './driver';

export interface PatternEntry {
  count: number;
  runs: string[];
  firstSeen: string;
  lastSeen: string;
}

export interface Ledger {
  patterns: Record<string, PatternEntry>;
}

export function readLedger(path: string): Ledger {
  try {
    if (!existsSync(path)) {
      return { patterns: {} };
    }
    const raw: unknown = JSON.parse(readFileSync(path, 'utf8'));
    if (raw !== null && typeof raw === 'object' && typeof (raw as Ledger).patterns === 'object') {
      return raw as Ledger;
    }
    return { patterns: {} };
  } catch {
    return { patterns: {} }; // corrupt ledger degrades to empty — the ledger is ephemeral working memory
  }
}

export function writeLedger(path: string, ledger: Ledger): void {
  writeFileSync(path, JSON.stringify(ledger, null, 2));
}

/** Book this run's pattern occurrences. A repeat adds a count — never a new entry. */
export function updateLedger(ledger: Ledger, keys: string[], runId: string, date: string): Ledger {
  for (const key of keys) {
    const entry = ledger.patterns[key];
    if (entry === undefined) {
      ledger.patterns[key] = { count: 1, runs: [runId], firstSeen: date, lastSeen: date };
    } else {
      entry.count += 1;
      if (!entry.runs.includes(runId)) {
        entry.runs.push(runId);
      }
      entry.lastSeen = date;
    }
  }
  return ledger;
}

function normalizeCoverageRequest(request: string): string {
  const fn = /^(.+) \(function\)$/.exec(request);
  if (fn) return fn[1];
  const part = /^microcontroller part (.+)$/.exec(request);
  if (part) return `mcu-part:${part[1]}`;
  const family = /^microcontroller family (.+)$/.exec(request);
  if (family) return `mcu-family:${family[1]}`;
  return request;
}

/**
 * The MECHANICAL capability keys of one conversation — its surfaced limitations, parsed from the
 * renderer's own single-source formats (coverage lines, unrepresentable values, #50 remainder lines)
 * plus the session's failedExtractionValues. These feed the honest-limitation accumulation regardless
 * of the conversation's overall triage bucket: a surfaced limitation IS honest evidence even when the
 * same conversation also carries a separate silent defect.
 */
export function capabilityKeys(record: ConversationRecord): string[] {
  const keys = new Set<string>();
  const text = record.renderedArtifact;
  if (text !== undefined) {
    const lines = text.split('\n');
    let inCoverage = false;
    let inUnrepresentable = false;
    for (const line of lines) {
      if (line === COVERAGE_HEADING) {
        inCoverage = true;
        inUnrepresentable = false;
        continue;
      }
      if (line === UNREPRESENTABLE_HEADING) {
        inUnrepresentable = true;
        inCoverage = false;
        continue;
      }
      if (!line.startsWith('  ')) {
        inCoverage = false;
        inUnrepresentable = false;
      }
      const item = /^ {2}- (.+)$/.exec(line);
      if (inCoverage && item) {
        keys.add(normalizeCoverageRequest(item[1].split(': ')[0]));
      }
      if (inUnrepresentable && item && item[1].endsWith(UNREPRESENTABLE_SUFFIX)) {
        keys.add(item[1].slice(0, -UNREPRESENTABLE_SUFFIX.length));
      }
      const remainder = /declared (\w+) connections/.exec(line);
      if (remainder) {
        keys.add(`unattributed:${remainder[1]}`);
      }
    }
  }
  for (const v of record.failedExtractionValues ?? []) {
    keys.add(v);
  }
  return [...keys];
}

/** One triage FINDING in its conversation — Increment A's unit: findings, not conversations, are what
 *  the headline counts, the queue drafts from, and the ledger keys on (the conv-4 swallow). */
export interface FindingOccurrence {
  record: ConversationRecord;
  finding: TriageFinding;
}

export interface RunPatterns {
  /** key -> the silent-defect FINDINGS carrying it (canary EXCLUDED — ratified: calibration only). */
  silentDefects: Map<string, FindingOccurrence[]>;
  /** capability key -> occurrence count this run (from every non-canary record's mechanical surfaces). */
  honest: Map<string, ConversationRecord[]>;
  /** judge-error FINDINGS (non-canary) — the calibration signal, one entry per overturned claim. */
  judgeErrors: FindingOccurrence[];
}

export function collectRunPatterns(records: ConversationRecord[]): RunPatterns {
  const silentDefects = new Map<string, FindingOccurrence[]>();
  const honest = new Map<string, ConversationRecord[]>();
  const judgeErrors: FindingOccurrence[] = [];
  for (const r of records) {
    if (r.canary) {
      continue; // canary disagreement is calibration signal ONLY (operator-ratified) — shown separately
    }
    for (const finding of r.triage?.findings ?? []) {
      if (finding.bucket === 'silent-defect') {
        const key = `${r.persona.brief.id}:silent-defect`;
        silentDefects.set(key, [...(silentDefects.get(key) ?? []), { record: r, finding }]);
      }
      if (finding.bucket === 'judge-error') {
        judgeErrors.push({ record: r, finding });
      }
    }
    for (const key of capabilityKeys(r)) {
      honest.set(key, [...(honest.get(key) ?? []), r]);
    }
  }
  return { silentDefects, honest, judgeErrors };
}

/** Every ledger-accumulating key this run produced (one entry per occurrence — a conversation with two
 *  silent-defect findings books count 2). */
export function allPatternOccurrences(patterns: RunPatterns): string[] {
  const keys: string[] = [];
  for (const [key, occurrences] of patterns.silentDefects) {
    for (let i = 0; i < occurrences.length; i++) keys.push(key);
  }
  for (const [key, records] of patterns.honest) {
    for (let i = 0; i < records.length; i++) keys.push(key);
  }
  return keys;
}
