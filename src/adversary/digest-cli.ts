// M7 Layer 4 — the single human touchpoint: `npm run digest`. Read-only, zero LLM, zero network, no
// key needed: prints the LATEST run's digest plus the proposal-queue summary. The weekly cadence is the
// operator's — nothing here schedules anything.

import process from 'node:process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { readRejections } from './queue';

function latestRunDir(root: string): string | undefined {
  if (!existsSync(root)) return undefined;
  const dirs = readdirSync(root)
    .map((name) => join(root, name))
    .filter((p) => statSync(p).isDirectory() && existsSync(join(p, 'digest.md')))
    .sort();
  return dirs[dirs.length - 1];
}

function main(): void {
  const reportsRoot = join(process.cwd(), 'reports', 'adversary');
  const queueDir = join(process.cwd(), 'proposals');

  const latest = latestRunDir(reportsRoot);
  if (latest === undefined) {
    console.log('No adversary runs found (reports/adversary/ has no digest yet). Run: npm run adversary');
  } else {
    console.log(readFileSync(join(latest, 'digest.md'), 'utf8'));
  }

  const pending: Record<string, string[]> = {};
  let pendingCount = 0;
  if (existsSync(queueDir)) {
    for (const file of readdirSync(queueDir)) {
      if (!file.endsWith('.md')) continue;
      const content = readFileSync(join(queueDir, file), 'utf8');
      const kind = /^kind: (.+)$/m.exec(content)?.[1] ?? 'unknown';
      const pattern = /^pattern: (.+)$/m.exec(content)?.[1] ?? '?';
      pending[kind] = [...(pending[kind] ?? []), `${file} (${pattern})`];
      pendingCount += 1;
    }
  }
  const rejected = readRejections(queueDir).size;

  console.log('');
  console.log('── Proposal queue (read-and-sign; nothing files, applies, or promotes itself) ──');
  console.log(`${pendingCount} proposal(s) pending · ${rejected} pattern(s) rejected-do-not-redraft`);
  for (const [kind, files] of Object.entries(pending)) {
    console.log(`  ${kind}:`);
    for (const f of files) {
      console.log(`    - proposals/${f}`);
    }
  }
  if (pendingCount === 0) {
    console.log('  (queue empty)');
  }
}

main();
