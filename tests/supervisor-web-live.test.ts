// The `npm run web:live` supervisor (Phase 1 local runtime bridge). Every rule is proved over FAKE
// children and a FAKE port probe: no process is spawned, no port is bound, no credential is real.
//
// The load-bearing assertion is the environment split. Vite inlines its environment into a browser
// bundle, so a provider secret surviving into the Vite child is one mistake away from being served to a
// web page. The API child gets the key; the Vite child's copy has it — and every other provider secret —
// DELETED, not blanked.

import { describe, it, expect, vi } from 'vitest';
import {
  PROVIDER_SECRET_ENV_VARS,
  RUNTIME_ENV_VAR,
  LIVE_RUNTIME,
  apiChildEnv,
  viteChildEnv,
  exitCodeFor,
  describeExit,
  runSupervisor,
  type ChildLike,
  type ChildName,
  type SupervisorIo,
} from '../src/supervisor/supervisor-core';

const FAKE_KEY = 'sk-ant-NOT-A-REAL-KEY-0123456789';

const ENV: NodeJS.ProcessEnv = {
  PATH: '/usr/bin',
  ANTHROPIC_API_KEY: FAKE_KEY,
  ANTHROPIC_MODEL: 'claude-haiku-4-5-20251001',
  OPENAI_API_KEY: 'sk-openai-fake',
  HOME: '/home/node',
};

/** A fake child: records kills and lets a test fire 'exit' / 'error' deterministically. */
class FakeChild implements ChildLike {
  readonly kills: (NodeJS.Signals | undefined)[] = [];
  private exitListeners: ((code: number | null, signal: string | null) => void)[] = [];
  private errorListeners: ((err: Error) => void)[] = [];

  on(event: 'exit', listener: (code: number | null, signal: string | null) => void): void;
  on(event: 'error', listener: (err: Error) => void): void;
  on(event: 'exit' | 'error', listener: never): void {
    if (event === 'exit') this.exitListeners.push(listener);
    else this.errorListeners.push(listener);
  }

  kill(signal?: NodeJS.Signals): void {
    this.kills.push(signal);
  }

  emitExit(code: number | null, signal: string | null = null): void {
    for (const l of this.exitListeners) l(code, signal);
  }

  emitError(err: Error): void {
    for (const l of this.errorListeners) l(err);
  }
}

interface Harness {
  io: SupervisorIo;
  children: Map<ChildName, FakeChild>;
  envs: Map<ChildName, NodeJS.ProcessEnv>;
  logs: string[];
  errors: string[];
  interrupt: () => void;
}

function harness(freePorts = true): Harness {
  const children = new Map<ChildName, FakeChild>();
  const envs = new Map<ChildName, NodeJS.ProcessEnv>();
  const logs: string[] = [];
  const errors: string[] = [];
  let interruptHandler: () => void = () => undefined;
  const io: SupervisorIo = {
    spawn: (name, env) => {
      const child = new FakeChild();
      children.set(name, child);
      envs.set(name, env);
      return child;
    },
    isPortFree: async () => freePorts,
    log: (line) => logs.push(line),
    error: (line) => errors.push(line),
    onInterrupt: (handler) => {
      interruptHandler = handler;
    },
  };
  return { io, children, envs, logs, errors, interrupt: () => interruptHandler() };
}

/** Let the supervisor's awaited port probes settle before asserting on spawned children. */
async function flush(): Promise<void> {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
}

const PORTS = [
  { label: 'the local API server', host: '127.0.0.1', port: 5177 },
  { label: 'the Vite dev server', host: '0.0.0.0', port: 5176 },
];

// ---- environment isolation -------------------------------------------------------------------------

describe('child environment isolation', () => {
  it('the API child RECEIVES the configured credential', () => {
    expect(apiChildEnv(ENV).ANTHROPIC_API_KEY).toBe(FAKE_KEY);
    expect(apiChildEnv(ENV).ANTHROPIC_MODEL).toBe('claude-haiku-4-5-20251001');
  });

  it('the Vite child environment EXCLUDES every provider secret — deleted, not blanked', () => {
    const env = viteChildEnv(ENV);
    for (const name of PROVIDER_SECRET_ENV_VARS) {
      expect(Object.prototype.hasOwnProperty.call(env, name)).toBe(false);
      expect(env[name]).toBeUndefined();
    }
  });

  it('no secret VALUE survives anywhere in the Vite child environment', () => {
    const serialized = JSON.stringify(viteChildEnv(ENV));
    expect(serialized).not.toContain(FAKE_KEY);
    expect(serialized).not.toContain('sk-openai-fake');
    expect(serialized).not.toContain('sk-ant-');
  });

  it('the Vite child keeps ordinary variables and gains the explicit live-runtime marker', () => {
    const env = viteChildEnv(ENV);
    expect(env.PATH).toBe('/usr/bin');
    expect(env[RUNTIME_ENV_VAR]).toBe(LIVE_RUNTIME);
  });

  it('the secret list covers the credentials this repository can actually receive', () => {
    expect(PROVIDER_SECRET_ENV_VARS).toContain('ANTHROPIC_API_KEY');
    expect(PROVIDER_SECRET_ENV_VARS).toContain('ANTHROPIC_AUTH_TOKEN');
  });

  it('the split is applied when the children are actually spawned', async () => {
    const h = harness();
    const run = runSupervisor(h.io, { env: ENV, ports: PORTS });
    await flush();
    h.children.get('api')?.emitExit(0);
    await run;
    expect(h.envs.get('api')?.ANTHROPIC_API_KEY).toBe(FAKE_KEY);
    expect(h.envs.get('vite')?.ANTHROPIC_API_KEY).toBeUndefined();
    expect(h.envs.get('vite')?.[RUNTIME_ENV_VAR]).toBe(LIVE_RUNTIME);
  });
});

// ---- exit-code policy ------------------------------------------------------------------------------

describe('exit-code policy', () => {
  it('propagates a numeric exit code and treats signal termination as failure', () => {
    expect(exitCodeFor(0, null)).toBe(0);
    expect(exitCodeFor(3, null)).toBe(3);
    expect(exitCodeFor(null, 'SIGSEGV')).toBe(1);
    expect(exitCodeFor(null, null)).toBe(0);
  });

  it('names WHICH child failed, and never prints an environment value', () => {
    expect(describeExit('api', 7, null)).toContain('the local API server');
    expect(describeExit('api', 7, null)).toContain('7');
    expect(describeExit('vite', 0, null)).toContain('exited cleanly');
    expect(describeExit('vite', null, 'SIGTERM')).toContain('SIGTERM');
    for (const line of [describeExit('api', 7, null), describeExit('vite', null, 'SIGTERM')]) {
      expect(line).not.toContain(FAKE_KEY);
    }
  });
});

// ---- supervision -----------------------------------------------------------------------------------

describe('supervision', () => {
  it('starts BOTH children when the ports are free', async () => {
    const h = harness();
    const run = runSupervisor(h.io, { env: ENV, ports: PORTS });
    await flush();
    expect([...h.children.keys()].sort()).toEqual(['api', 'vite']);
    h.children.get('api')?.emitExit(0);
    await run;
  });

  it('terminates the SIBLING when either child exits, and propagates the failure code', async () => {
    for (const [failing, sibling] of [
      ['api', 'vite'],
      ['vite', 'api'],
    ] as const) {
      const h = harness();
      const run = runSupervisor(h.io, { env: ENV, ports: PORTS });
      await flush();
      h.children.get(failing)?.emitExit(4);
      expect(await run).toBe(4);
      expect(h.children.get(sibling)?.kills).toEqual(['SIGTERM']);
      // The child that exited on its own is not killed again.
      expect(h.children.get(failing)?.kills).toEqual([]);
      expect(h.errors.join('\n')).toContain(failing === 'api' ? 'the local API server' : 'the Vite dev server');
    }
  });

  it('a clean exit of one child still stops the other and reports success', async () => {
    const h = harness();
    const run = runSupervisor(h.io, { env: ENV, ports: PORTS });
    await flush();
    h.children.get('vite')?.emitExit(0);
    expect(await run).toBe(0);
    expect(h.children.get('api')?.kills).toEqual(['SIGTERM']);
  });

  it('a spawn error names the child and fails, without echoing a command line or environment', async () => {
    const h = harness();
    const run = runSupervisor(h.io, { env: ENV, ports: PORTS });
    await flush();
    h.children.get('api')?.emitError(Object.assign(new Error(`ENOENT ${FAKE_KEY}`), { name: 'Error' }));
    expect(await run).toBe(1);
    const output = [...h.logs, ...h.errors].join('\n');
    expect(output).toContain('the local API server');
    expect(output).not.toContain(FAKE_KEY);
    expect(output).not.toContain('ENOENT sk-ant');
  });

  it('Ctrl-C stops both children cleanly and exits 0', async () => {
    const h = harness();
    const run = runSupervisor(h.io, { env: ENV, ports: PORTS });
    await flush();
    h.interrupt();
    expect(await run).toBe(0);
    expect(h.children.get('api')?.kills).toEqual(['SIGTERM']);
    expect(h.children.get('vite')?.kills).toEqual(['SIGTERM']);
  });

  it('the first exit wins — a later exit cannot change the reported status', async () => {
    const h = harness();
    const run = runSupervisor(h.io, { env: ENV, ports: PORTS });
    await flush();
    h.children.get('api')?.emitExit(9);
    h.children.get('vite')?.emitExit(0);
    expect(await run).toBe(9);
  });
});

// ---- port policy -----------------------------------------------------------------------------------

describe('occupied ports', () => {
  it('FAILS instead of killing the occupant, and spawns nothing', async () => {
    const h = harness(false);
    const spawn = vi.spyOn(h.io, 'spawn');
    expect(await runSupervisor(h.io, { env: ENV, ports: PORTS })).toBe(1);
    expect(spawn).not.toHaveBeenCalled();
    const message = h.errors.join('\n');
    expect(message).toContain('already in use');
    expect(message).toContain('5177');
    expect(message).toMatch(/Nothing was killed/i);
  });
});
