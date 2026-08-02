// `npm run serve` — the local API server entry point. Like src/cli/interview.ts and src/adversary/cli.ts
// this file sits OUTSIDE the vitest glob: it is wiring plus a listen call, so CI never executes it and
// the hermetic-test rule holds. Everything worth asserting lives in handlers.ts / server.ts /
// runtime-deps.ts, which the deterministic suite covers directly.
//
// It prints the model and whether a key is configured — never the key itself, and never the environment.

import process from 'node:process';
import { API_HOST, API_PORT } from './contract';
import { buildApiDeps } from './runtime-deps';
import { createApiServer, listen } from './server';

async function main(): Promise<void> {
  const deps = buildApiDeps();
  const server = createApiServer(deps);
  try {
    const { host, port } = await listen(server);
    console.log(`Fabricius API server ready on http://${host}:${port} (loopback only)`);
    console.log(`  model: ${deps.model}`);
    console.log(
      deps.keyConfigured
        ? '  provider key: configured'
        : '  provider key: NOT configured — /api/capabilities reports keyConfigured:false and the conversation endpoints answer no-api-key',
    );
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'EADDRINUSE') {
      // Fixed port by design, exactly like vite's strictPort: fail clearly, never drift, never kill.
      console.error(`Fabricius API server: port ${API_PORT} on ${API_HOST} is already in use.`);
      console.error('Identify and stop the process that owns it, then start again. Nothing was killed.');
    } else {
      console.error(`Fabricius API server: failed to start (${code ?? 'unknown error'}).`);
    }
    process.exitCode = 1;
  }
}

void main();
