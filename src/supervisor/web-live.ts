// `npm run web:live` — the ONE operator command for the local live stack. It starts and supervises two
// children and nothing else: the loopback API server (which holds the provider key) and Vite (which
// holds none). No process-management dependency is introduced; this is a repository-owned script over
// node:child_process and node:net, and all of its POLICY lives in supervisor-core.ts where it is tested.
//
// Debugging the halves separately stays available: `npm run serve` and `npm run web`.
//
// Like the other entry points this file sits OUTSIDE the vitest glob — it is wiring plus a spawn.

import process from 'node:process';
import { spawn } from 'node:child_process';
import { connect } from 'node:net';
import { API_HOST, API_PORT } from '../api/contract';
import { runSupervisor, type ChildLike, type ChildName } from './supervisor-core';

const VITE_HOST = '0.0.0.0';
const VITE_PORT = 5176;

/** A port is "free" when a loopback connect attempt is refused. Read-only — nothing is bound or killed. */
function isPortFree(host: string, port: number): Promise<boolean> {
  const probeHost = host === '0.0.0.0' ? '127.0.0.1' : host;
  return new Promise((resolve) => {
    const socket = connect({ host: probeHost, port });
    const done = (free: boolean) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(free);
    };
    socket.setTimeout(1000);
    socket.once('connect', () => done(false));
    socket.once('timeout', () => done(true));
    socket.once('error', () => done(true));
  });
}

const COMMANDS: Record<ChildName, string[]> = {
  api: ['vite-node', 'src/api/serve.ts'],
  vite: ['vite'],
};

function spawnChild(name: ChildName, env: NodeJS.ProcessEnv): ChildLike {
  const [bin, ...args] = COMMANDS[name];
  return spawn(`node_modules/.bin/${bin}`, args, { stdio: 'inherit', env });
}

async function main(): Promise<void> {
  console.log('Starting the Fabricius local live stack:');
  console.log(`  API   http://${API_HOST}:${API_PORT}   (loopback only; holds the provider key)`);
  console.log(`  Web   http://${VITE_HOST}:${VITE_PORT}     (no provider credentials in this process)`);

  const code = await runSupervisor(
    {
      spawn: spawnChild,
      isPortFree,
      log: (line) => console.log(line),
      error: (line) => console.error(line),
      onInterrupt: (handler) => process.on('SIGINT', handler),
    },
    {
      env: process.env,
      ports: [
        { label: 'the local API server', host: API_HOST, port: API_PORT },
        { label: 'the Vite dev server', host: VITE_HOST, port: VITE_PORT },
      ],
    },
  );

  process.exitCode = code;
}

void main();
