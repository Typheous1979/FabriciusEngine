// LOCAL DIAGNOSTIC CAPTURE (#94 slice 1) — server-side only, OFF unless FABRICIUS_DIAGNOSTICS=1.
//
// Purpose: when a preflight or review produces a blocker, write the minimum structured, redacted
// state needed to reproduce it deterministically — so a live failure becomes a replay fixture
// instead of another round of manual screenshotting.
//
// HARD BOUNDARIES (this slice):
//   - no hosted ingestion, no aggregation, no dashboards, no retention jobs, no LLM judging;
//   - no provider keys, authorization headers, environment values, raw transcripts, user prose
//     beyond normalized Requirements, or browser storage — a sanitizer + secret guard run before
//     every write and DROP rather than emit anything suspicious;
//   - a write failure NEVER changes a safety verdict. Diagnostics are observational: the caller
//     ignores the result, and the assessment stays fail-closed regardless.
// The schema is versioned so #84 (audit ops) and #85 (catalog ops) can consume it later without
// the conversation runtime taking any dependency on them.

import { mkdirSync, appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import type { Requirements } from '../shared/models/requirements';
import type { DecisionRecord } from '../shared/models/conversation-decisions';
import type { PreflightBlocker, PreflightStatus } from './preflight';

export const DIAGNOSTICS_SCHEMA_VERSION = 1;
export const DIAGNOSTICS_ENV_VAR = 'FABRICIUS_DIAGNOSTICS';
export const DIAGNOSTICS_DIR_ENV_VAR = 'FABRICIUS_DIAGNOSTICS_DIR';
export const DEFAULT_DIAGNOSTICS_DIR = 'reports/diagnostics';

export const DIAGNOSTIC_EVENT_TYPES = [
  'conversation-preflight',
  'blocker-routed',
  'requirements-review',
  'generation-attempt',
  'runtime-failure',
] as const;
export type DiagnosticEventType = (typeof DIAGNOSTIC_EVENT_TYPES)[number];

/** What became of a blocker by the time the event was written. */
export type BlockerDisposition = 'resolved' | 'carried' | 'declined' | 'abandoned' | 'raised';

export interface DiagnosticBlocker {
  code: string;
  ownership: string;
  subject?: string;
  fingerprint: string;
  remediationCategory: string;
  disposition: BlockerDisposition;
}

export interface DiagnosticEvent {
  schemaVersion: number;
  runId: string;
  seq: number;
  timestamp: string;
  type: DiagnosticEventType;
  engineVersion: string;
  /** Model identifier only — never a credential, never an endpoint with auth. */
  modelId?: string;
  promptId?: string;
  catalogFingerprint: string;
  /** NORMALIZED requirements only (the typed object), never raw prose. */
  requirements?: Requirements;
  decisions?: DecisionRecord[];
  blockers: DiagnosticBlocker[];
  outcome: string;
  turnCount: number;
  repeatedQuestionCount: number;
}

export interface DiagnosticsConfig {
  enabled: boolean;
  dir: string;
  runId: string;
  engineVersion: string;
  catalogFingerprint: string;
}

/** Secret-shaped patterns. Any hit anywhere in the payload FAILS THE WRITE CLOSED (nothing is
 *  written) rather than attempting a partial redaction — the safe direction for a diagnostic. */
const SECRET_PATTERNS: RegExp[] = [
  /sk-ant-[A-Za-z0-9_-]{8,}/,
  /\bBearer\s+[A-Za-z0-9._-]{8,}/i,
  /\b(authorization|x-api-key|api[_-]?key|secret|password|token)\b\s*[:=]\s*\S/i,
  /ANTHROPIC_[A-Z_]*KEY/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];

export function containsSecretShapedText(text: string): boolean {
  return SECRET_PATTERNS.some((re) => re.test(text));
}

/** Keys that must never appear in a diagnostic payload, at any depth. */
const FORBIDDEN_KEYS = new Set([
  'transcript',
  'turns',
  'apiKey',
  'authorization',
  'headers',
  'env',
  'stack',
  'localStorage',
  'sessionStorage',
  'cookies',
  'notes', // free user prose: not needed to reproduce a deterministic blocker
]);

/**
 * Recursively strip forbidden keys. Returns the sanitized clone; the caller then runs the
 * secret-pattern guard over the serialized result before writing.
 */
export function sanitizeDiagnosticPayload(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sanitizeDiagnosticPayload);
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(k)) continue;
      out[k] = sanitizeDiagnosticPayload(v);
    }
    return out;
  }
  return value;
}

/** Read the switch. Absent/anything-but-"1" keeps the runtime byte-identical to today. */
export function diagnosticsEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env[DIAGNOSTICS_ENV_VAR] === '1';
}

export function diagnosticsDir(env: NodeJS.ProcessEnv = process.env): string {
  return env[DIAGNOSTICS_DIR_ENV_VAR] ?? DEFAULT_DIAGNOSTICS_DIR;
}

/**
 * The writer. Every method is a no-op when disabled, and every write is wrapped so a filesystem
 * failure can never propagate into a safety decision (§4: "a diagnostic write failure must never
 * make the design appear valid").
 */
export class DiagnosticsRecorder {
  private seq = 0;
  private readonly runDir: string;
  private started = false;
  /** Set when a write failed — surfaced as a local warning only. */
  lastWarning?: string;

  constructor(private readonly config: DiagnosticsConfig) {
    this.runDir = join(config.dir, config.runId);
  }

  static fromEnv(
    runId: string,
    meta: { engineVersion: string; catalogFingerprint: string },
    env: NodeJS.ProcessEnv = process.env,
  ): DiagnosticsRecorder {
    return new DiagnosticsRecorder({
      enabled: diagnosticsEnabled(env),
      dir: diagnosticsDir(env),
      runId,
      engineVersion: meta.engineVersion,
      catalogFingerprint: meta.catalogFingerprint,
    });
  }

  get enabled(): boolean {
    return this.config.enabled;
  }

  get directory(): string {
    return this.runDir;
  }

  private ensureStarted(): void {
    if (this.started) return;
    mkdirSync(this.runDir, { recursive: true });
    const manifest = {
      schemaVersion: DIAGNOSTICS_SCHEMA_VERSION,
      runId: this.config.runId,
      engineVersion: this.config.engineVersion,
      catalogFingerprint: this.config.catalogFingerprint,
      // Deliberately no start timestamp in the manifest: keeps manifests byte-comparable in tests.
      artifacts: ['manifest.json', 'events.jsonl'],
    };
    writeFileSync(join(this.runDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    this.started = true;
  }

  /** Record one event. Returns the written event (for tests) or undefined when disabled/dropped. */
  record(
    event: Omit<
      DiagnosticEvent,
      'schemaVersion' | 'runId' | 'seq' | 'timestamp' | 'engineVersion' | 'catalogFingerprint'
    > & { timestamp?: string },
  ): DiagnosticEvent | undefined {
    if (!this.config.enabled) return undefined;
    this.seq += 1;
    const full: DiagnosticEvent = {
      schemaVersion: DIAGNOSTICS_SCHEMA_VERSION,
      runId: this.config.runId,
      seq: this.seq,
      timestamp: event.timestamp ?? new Date().toISOString(),
      engineVersion: this.config.engineVersion,
      catalogFingerprint: this.config.catalogFingerprint,
      ...event,
    };
    const sanitized = sanitizeDiagnosticPayload(full);
    const line = JSON.stringify(sanitized);
    if (containsSecretShapedText(line)) {
      // Fail CLOSED on the diagnostic, never on the product: drop the event, warn locally.
      this.lastWarning = 'diagnostic event dropped: secret-shaped content detected';
      return undefined;
    }
    try {
      this.ensureStarted();
      appendFileSync(join(this.runDir, 'events.jsonl'), `${line}\n`);
    } catch (err) {
      this.lastWarning = `diagnostic write failed: ${err instanceof Error ? err.name : 'unknown'}`;
      return undefined;
    }
    return sanitized as DiagnosticEvent;
  }

  /** The deterministic replay artifact — the minimum state to reproduce a blocker without an LLM. */
  writeReplay(replay: PreflightReplayArtifact): boolean {
    if (!this.config.enabled) return false;
    const sanitized = sanitizeDiagnosticPayload(replay);
    const body = `${JSON.stringify(sanitized, null, 2)}\n`;
    if (containsSecretShapedText(body)) {
      this.lastWarning = 'replay artifact dropped: secret-shaped content detected';
      return false;
    }
    try {
      this.ensureStarted();
      writeFileSync(join(this.runDir, 'replay.json'), body);
      return true;
    } catch (err) {
      this.lastWarning = `replay write failed: ${err instanceof Error ? err.name : 'unknown'}`;
      return false;
    }
  }
}

/**
 * The replay artifact: normalized Requirements + carried decision state + the EXPECTED outcome.
 * Replaying it re-runs the deterministic preflight and compares — no provider, no transcript.
 */
export interface PreflightReplayArtifact {
  schemaVersion: number;
  runId: string;
  engineVersion: string;
  catalogFingerprint: string;
  requirements: Requirements;
  decisions: DecisionRecord[];
  expected: {
    status: PreflightStatus;
    blockerCodes: string[];
    ownerships: string[];
    fingerprints: string[];
    mayOfferReview: boolean;
    generationEligible: boolean;
  };
}

export function buildReplayArtifact(input: {
  runId: string;
  engineVersion: string;
  catalogFingerprint: string;
  requirements: Requirements;
  decisions: readonly DecisionRecord[];
  status: PreflightStatus;
  blockers: readonly PreflightBlocker[];
  mayOfferReview: boolean;
  generationEligible: boolean;
}): PreflightReplayArtifact {
  return {
    schemaVersion: DIAGNOSTICS_SCHEMA_VERSION,
    runId: input.runId,
    engineVersion: input.engineVersion,
    catalogFingerprint: input.catalogFingerprint,
    requirements: input.requirements,
    decisions: [...input.decisions],
    expected: {
      status: input.status,
      blockerCodes: input.blockers.map((b) => b.code),
      ownerships: input.blockers.map((b) => b.ownership),
      fingerprints: input.blockers.map((b) => b.fingerprint),
      mayOfferReview: input.mayOfferReview,
      generationEligible: input.generationEligible,
    },
  };
}
