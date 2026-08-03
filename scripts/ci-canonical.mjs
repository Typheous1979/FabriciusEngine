// The SHARED canonical gate runner — `npm run ci:canonical` (issue #86 slice 1 / PR #88).
// ONE definition of the gate sequence, executed identically on a developer machine, in the
// devcontainer (the gate of record, CLAUDE.md), and in GitHub-hosted CI — the workflow invokes THIS
// command instead of maintaining a duplicate step list, so the two can never drift.
//
// Dependency-free BY DESIGN: plain Node + node:child_process only, because stage 1 is `npm ci` —
// nothing from node_modules may be needed to start. Deterministic: the stages carry no seed or model
// overrides (the committed property seed and the frozen eval inputs run byte-identical to the local
// gate). Hermetic: no paid, live-provider, or adversarial command appears here, no provider
// credential is referenced, and nothing about the environment is ever printed.
//
// Behavior: run the stages IN ORDER, fail fast on the first failing stage, propagate that stage's
// actual exit code, print a clear banner at each stage start/end, and finish with a concise summary.

import { spawnSync } from 'node:child_process';
import console from 'node:console';
import process from 'node:process';

/** The canonical order (CLAUDE.md). Do not reorder, remove, or extend without a governance change. */
const STAGES = [
  { name: 'npm ci', command: 'npm', args: ['ci'] },
  { name: 'lint', command: 'npm', args: ['run', 'lint'] },
  { name: 'typecheck', command: 'npm', args: ['run', 'typecheck'] },
  { name: 'unit tests', command: 'npm', args: ['test'] },
  { name: 'web build', command: 'npm', args: ['run', 'web:build'] },
  { name: 'eval (full)', command: 'npm', args: ['run', 'eval'] },
  { name: 'eval (smoke)', command: 'npm', args: ['run', 'eval:smoke'] },
  { name: 'properties', command: 'npx', args: ['vitest', 'run', 'tests/properties/'] },
];

const line = '='.repeat(64);
const results = [];
const startedAt = Date.now();

for (const [index, stage] of STAGES.entries()) {
  const label = `[${index + 1}/${STAGES.length}] ${stage.name}`;
  console.log(`\n${line}\n${label} — starting\n${line}`);
  const t0 = Date.now();
  // shell:true keeps npm/npx resolution portable across the dev container, macOS, and the
  // GitHub-hosted runner; stdio inherit streams each stage's own output verbatim.
  const run = spawnSync(`${stage.command} ${stage.args.join(' ')}`, {
    stdio: 'inherit',
    shell: true,
  });
  const seconds = ((Date.now() - t0) / 1000).toFixed(1);
  const code = run.status ?? 1;
  results.push({ name: stage.name, code, seconds });
  if (code !== 0) {
    console.error(`\n${line}\n${label} — FAILED (exit ${code}, ${seconds}s)\n${line}`);
    printSummary();
    process.exit(code); // fail fast, propagating the stage's actual exit code
  }
  console.log(`\n${label} — passed (${seconds}s)`);
}

printSummary();
process.exit(0);

function printSummary() {
  const total = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(`\n${line}\nCanonical gate summary\n${line}`);
  for (const r of results) {
    console.log(`  ${r.code === 0 ? 'PASS' : `FAIL(${r.code})`}  ${r.name} (${r.seconds}s)`);
  }
  const remaining = STAGES.length - results.length;
  if (remaining > 0) {
    console.log(`  SKIPPED  ${remaining} stage(s) after the failure`);
  }
  const failed = results.some((r) => r.code !== 0);
  console.log(`\n  FINAL: ${failed ? 'FAIL' : 'PASS'} (${total}s total)\n${line}`);
}
