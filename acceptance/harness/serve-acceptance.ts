// The acceptance-stack entry — ONE process per stack, started by the Playwright webServer runner:
//   vite-node acceptance/harness/serve-acceptance.ts replay    -> web 127.0.0.1:5276, API 127.0.0.1:5277
//   vite-node acceptance/harness/serve-acceptance.ts no-key    -> web 127.0.0.1:5286, API 127.0.0.1:5287
//
// Each stack is the REAL runtime with exactly one substitution:
//   - replay: the real API handlers/server + the real conversation/extraction/recommend modules, wired
//     around the ReplayLlmClient (fixtures only, no provider SDK, no network, no key);
//   - no-key: the REAL production dependency builder over an EMPTY environment — the true
//     keyConfigured:false posture, constructing nothing.
// Vite runs IN-PROCESS via its JS API (no child processes to orphan): localhost-only acceptance ports,
// strictPort, the same /api proxy shape as vite.config.ts, and VITE_FABRICIUS_RUNTIME=local-live so the
// browser mounts the live runtime — never the offline demonstration.
//
// SAFETY POSTURE (fails closed, in order):
//   1. any provider-credential variable present  -> refuse to start (names printed, never values);
//   2. an occupied acceptance port               -> refuse to start; NOTHING is ever killed;
//   3. SIGTERM/SIGINT                            -> close both servers, exit 0 (Playwright's teardown).
// Production runtime modes, ports, and configs are untouched: this file changes nothing under src/.
//
// Like every entry point this file sits OUTSIDE the vitest glob — policy lives in acceptance-stacks.ts.

import process from 'node:process';
import { createServer as createViteServer, type ViteDevServer } from 'vite';
import type { Server } from 'node:http';
import { LIVE_RUNTIME, RUNTIME_ENV_VAR } from '../../src/supervisor/supervisor-core';
import { createApiServer, listen } from '../../src/api/server';
import { buildApiDeps } from '../../src/api/runtime-deps';
import type { ApiDeps } from '../../src/api/handlers';
import {
  ACCEPTANCE_HOST,
  ACCEPTANCE_STACKS,
  buildReplayDeps,
  guardKeyless,
  type StackName,
} from './acceptance-stacks';

async function main(): Promise<void> {
  const present = guardKeyless();
  if (present.length > 0) {
    console.error(
      `acceptance harness: provider credential variable(s) present: ${present.join(', ')}. ` +
        'This tier is keyless BY CONTRACT — unset them (e.g. env -u ANTHROPIC_API_KEY npm run acceptance:keyless) and start again.',
    );
    process.exit(1);
    return;
  }

  const stackName = process.argv[2] as StackName | undefined;
  if (stackName === undefined || !(stackName in ACCEPTANCE_STACKS)) {
    console.error('usage: vite-node acceptance/harness/serve-acceptance.ts <replay|no-key>');
    process.exit(1);
    return;
  }
  const ports = ACCEPTANCE_STACKS[stackName];

  // The no-key stack uses the REAL production builder over an EMPTY env: the same code path an
  // operator hits when the key is missing — keyConfigured:false, no session, nothing constructed.
  const deps: ApiDeps = stackName === 'replay' ? buildReplayDeps() : buildApiDeps({ env: {} });

  const apiServer: Server = createApiServer(deps);
  try {
    await listen(apiServer, { host: ACCEPTANCE_HOST, port: ports.api });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'EADDRINUSE') {
      console.error(
        `acceptance harness (${stackName}): port ${ports.api} on ${ACCEPTANCE_HOST} is already in use. ` +
          'Identify and stop the process that owns it, then start again. Nothing was killed.',
      );
    } else {
      console.error(`acceptance harness (${stackName}): API server failed to start (${code ?? 'unknown'}).`);
    }
    process.exit(1);
    return;
  }

  // The live-runtime selector the browser bundle reads — set for THIS process's Vite only.
  process.env[RUNTIME_ENV_VAR] = LIVE_RUNTIME;

  let vite: ViteDevServer;
  try {
    vite = await createViteServer({
      configFile: false,
      esbuild: { jsx: 'automatic', jsxImportSource: 'react' },
      server: {
        host: ACCEPTANCE_HOST, // localhost-only: acceptance never binds an externally reachable interface
        port: ports.web,
        strictPort: true, // occupied => fail clearly; never drift, never kill
        open: false,
        proxy: {
          '/api': { target: `http://${ACCEPTANCE_HOST}:${ports.api}`, changeOrigin: false },
        },
      },
      logLevel: 'warn',
    });
    await vite.listen();
  } catch (err) {
    console.error(
      `acceptance harness (${stackName}): Vite failed to start on ${ACCEPTANCE_HOST}:${ports.web} — ` +
        `${err instanceof Error ? err.message : 'unknown error'}. Nothing was killed.`,
    );
    apiServer.close();
    process.exit(1);
    return;
  }

  console.log(
    `acceptance ${stackName} stack ready: web http://${ACCEPTANCE_HOST}:${ports.web} -> api http://${ACCEPTANCE_HOST}:${ports.api}`,
  );

  let closing = false;
  const shutdown = (): void => {
    if (closing) return;
    closing = true;
    void (async () => {
      await vite.close().catch(() => undefined);
      apiServer.close();
      process.exit(0);
    })();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

void main();
