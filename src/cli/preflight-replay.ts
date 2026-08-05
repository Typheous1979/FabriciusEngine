// `npm run preflight:replay <path/to/replay.json>` — keyless deterministic replay of a diagnostic
// artifact (#94). No provider, no transcript, no network: it re-runs the shared preflight over the
// artifact's normalized Requirements and compares against the recorded expectation.
//
// Like the other entry points this file sits OUTSIDE the vitest glob (wiring + exit codes); the
// logic it calls lives in src/application/preflight-replay.ts and is unit-tested there.

import { readFileSync } from 'node:fs';
import process from 'node:process';
import console from 'node:console';
import { FixtureComponentSearchProvider } from '../modules/search/fixture-provider';
import { isReplayArtifact, replayPreflight } from '../application/preflight-replay';

async function main(): Promise<void> {
  const path = process.argv[2];
  if (path === undefined) {
    console.error('usage: npm run preflight:replay -- <path/to/replay.json>');
    process.exitCode = 1;
    return;
  }
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (!isReplayArtifact(parsed)) {
    console.error(`${path}: not a preflight replay artifact (schema mismatch)`);
    process.exitCode = 1;
    return;
  }
  const outcome = await replayPreflight(parsed, new FixtureComponentSearchProvider());
  if (outcome.ok) {
    console.log(`replay OK — ${parsed.expected.status}, ${parsed.expected.blockerCodes.length} blocker(s) reproduced`);
    return;
  }
  console.error('replay MISMATCH:');
  for (const m of outcome.mismatches) {
    console.error(`  ${m.field}: expected ${JSON.stringify(m.expected)}, got ${JSON.stringify(m.actual)}`);
  }
  process.exitCode = 1;
}

void main();
