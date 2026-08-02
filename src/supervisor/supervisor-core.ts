// The web:live SUPERVISOR — pure policy, no process module, no sockets. Spawning, port probing and
// signal handling arrive through an injected IO seam, so every rule below is proved by deterministic
// tests with fake children: no real ports are bound and no real credential is used in CI.
//
// The rules this module exists to enforce:
//   1. CREDENTIAL ISOLATION. The API child receives ANTHROPIC_API_KEY. The Vite child's environment has
//      that variable — and every other provider secret we know of — explicitly DELETED. Vite inlines
//      env into a browser bundle; anything left in that child's environment is one `VITE_`-prefixed
//      mistake away from shipping to a web page. Deleting is not paranoia here, it is the boundary.
//   2. NO SILENT SECRET IN A LOG. Only variable NAMES are ever printed, never values.
//   3. SIBLINGS DIE TOGETHER. A half-running pair (Vite up, API down) is exactly the state that makes a
//      live page look broken for no visible reason, so the survivor is terminated.
//   4. FAILURE IS ATTRIBUTED AND PROPAGATED. The operator is told WHICH child failed and with what
//      status, and the supervisor exits non-zero.
//   5. OCCUPIED PORTS FAIL, THEY DO NOT GET CLEARED. Nothing is ever killed to make room.

/** Provider-secret variables scrubbed from the Vite child. Names only — values are never read here. */
export const PROVIDER_SECRET_ENV_VARS = [
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_AUTH_TOKEN',
  'ANTHROPIC_ADMIN_KEY',
  'CLAUDE_API_KEY',
  'CLAUDE_CODE_OAUTH_TOKEN',
  'OPENAI_API_KEY',
  'GEMINI_API_KEY',
  'GOOGLE_API_KEY',
  'HF_TOKEN',
] as const;

/** The explicit signal that selects the live runtime in the browser bundle. */
export const RUNTIME_ENV_VAR = 'VITE_FABRICIUS_RUNTIME';
export const LIVE_RUNTIME = 'local-live';

export type ChildName = 'api' | 'vite';

export const CHILD_LABEL: Record<ChildName, string> = {
  api: 'the local API server',
  vite: 'the Vite dev server',
};

/** The API child's environment: the parent's, unchanged. This is the ONE process that gets the key. */
export function apiChildEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return { ...env };
}

/**
 * The Vite child's environment: every known provider secret REMOVED, plus the explicit runtime marker.
 * Removal (not blanking) is deliberate — an empty-string variable is still a variable Vite could inline.
 */
export function viteChildEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const scrubbed: NodeJS.ProcessEnv = { ...env };
  for (const name of PROVIDER_SECRET_ENV_VARS) {
    delete scrubbed[name];
  }
  scrubbed[RUNTIME_ENV_VAR] = LIVE_RUNTIME;
  return scrubbed;
}

/** The exit status to propagate. A signal-terminated child is a failure unless we asked for it. */
export function exitCodeFor(code: number | null, signal: string | null): number {
  if (code !== null) return code;
  return signal === null ? 0 : 1;
}

/** Attribution line. Names the child and its status — never an environment value. */
export function describeExit(name: ChildName, code: number | null, signal: string | null): string {
  if (code !== null) {
    return code === 0
      ? `${CHILD_LABEL[name]} exited cleanly (code 0).`
      : `${CHILD_LABEL[name]} FAILED with exit code ${code}.`;
  }
  return `${CHILD_LABEL[name]} was terminated by signal ${signal ?? 'unknown'}.`;
}

export function describePortConflict(label: string, host: string, port: number): string {
  return [
    `Cannot start: ${label} needs ${host}:${port}, which is already in use.`,
    'Identify and stop the process that owns it, then run npm run web:live again.',
    'Nothing was killed — the ports are fixed by design so forwarding and instructions stay stable.',
  ].join('\n');
}

// ---- the injected IO seam --------------------------------------------------------------------------

export interface ChildLike {
  on(event: 'exit', listener: (code: number | null, signal: string | null) => void): void;
  on(event: 'error', listener: (err: Error) => void): void;
  kill(signal?: NodeJS.Signals): void;
}

export interface SupervisorIo {
  /** Spawn one child with the given environment. */
  spawn(name: ChildName, env: NodeJS.ProcessEnv): ChildLike;
  /** True when nothing is listening. Never mutates anything. */
  isPortFree(host: string, port: number): Promise<boolean>;
  log(line: string): void;
  error(line: string): void;
  /** Register the Ctrl-C handler; the supervisor uses it to shut both children down cleanly. */
  onInterrupt(handler: () => void): void;
}

export interface PortSpec {
  label: string;
  host: string;
  port: number;
}

export interface SupervisorOptions {
  env: NodeJS.ProcessEnv;
  ports: PortSpec[];
}

/**
 * Start and supervise both children. Resolves with the process exit code the operator should get.
 * Returns 1 without spawning anything when a required port is occupied.
 */
export async function runSupervisor(io: SupervisorIo, opts: SupervisorOptions): Promise<number> {
  for (const spec of opts.ports) {
    if (!(await io.isPortFree(spec.host, spec.port))) {
      io.error(describePortConflict(spec.label, spec.host, spec.port));
      return 1;
    }
  }

  const children = new Map<ChildName, ChildLike>();
  let settled = false;
  let resolveExit: (code: number) => void = () => undefined;
  const finished = new Promise<number>((resolve) => {
    resolveExit = resolve;
  });

  const stopAll = (except?: ChildName) => {
    for (const [name, child] of children) {
      if (name !== except) {
        child.kill('SIGTERM');
      }
    }
  };

  const settle = (code: number, except?: ChildName) => {
    if (settled) return;
    settled = true;
    stopAll(except);
    resolveExit(code);
  };

  children.set('api', io.spawn('api', apiChildEnv(opts.env)));
  children.set('vite', io.spawn('vite', viteChildEnv(opts.env)));

  for (const [name, child] of children) {
    child.on('exit', (code: number | null, signal: string | null) => {
      const status = exitCodeFor(code, signal);
      (status === 0 ? io.log : io.error)(describeExit(name, code, signal));
      if (!settled) {
        io.log(`Stopping the other child so the pair never runs half-up.`);
      }
      settle(status, name);
    });
    child.on('error', (err: Error) => {
      // Only the child NAME and the error's class reach the operator — never a spawned command line
      // or an environment value.
      io.error(`${CHILD_LABEL[name]} could not be started (${err.name}).`);
      settle(1, name);
    });
  }

  io.onInterrupt(() => {
    io.log('\nStopping the local live stack (Ctrl-C).');
    settle(0);
  });

  return finished;
}
