// The thin local API server — `node:http` and nothing else. No Express, no Fastify, no WebSockets, no
// RPC framework: the whole transport is body-reading, routing, JSON, and status codes, because every
// decision worth testing lives in handlers.ts (pure) and contract.ts (shared).
//
// Binding: LOOPBACK ONLY (127.0.0.1:5177). It is not reachable from another machine, and there are NO
// CORS headers — the browser reaches it exclusively through Vite's /api proxy on the same origin.
// A wildcard CORS header here would turn a loopback service into one any page could call.
//
// Credentials: this module never reads process.env. The deps arrive already built (runtime-deps.ts), so
// the key exists in exactly one place in the process and never in a response, a log line, or an error.

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import {
  API_HOST,
  API_PATHS,
  API_PORT,
  MAX_BODY_BYTES,
  SAFE_MESSAGES,
  errorEnvelope,
  validateCapabilitiesResponse,
  validateExtractResponse,
  validateGenerateResponse,
  validateTurnResponse,
  type ApiErrorCode,
} from './contract';
import {
  handleCapabilities,
  handleExtract,
  handleGenerate,
  handleTurn,
  type ApiDeps,
  type HandlerResult,
} from './handlers';

/** Read the body with a HARD byte ceiling. Oversized input is refused BEFORE parsing, let alone before
 *  any provider call — the request is destroyed rather than buffered to completion. */
function readBody(req: IncomingMessage): Promise<{ ok: true; text: string } | { ok: false; code: ApiErrorCode }> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let settled = false;
    const settle = (r: { ok: true; text: string } | { ok: false; code: ApiErrorCode }) => {
      if (!settled) {
        settled = true;
        resolve(r);
      }
    };
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        settle({ ok: false, code: 'too-large' });
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => settle({ ok: true, text: Buffer.concat(chunks).toString('utf8') }));
    req.on('error', () => settle({ ok: false, code: 'bad-request' }));
  });
}

/**
 * Validate the handler's own OUTBOUND response before it reaches the wire (the contract requires both
 * directions). A response that fails its own contract is answered as `server-unavailable` rather than
 * shipped — the browser must never have to reason about a half-valid success envelope.
 */
export function checkOutbound(path: string, result: HandlerResult): HandlerResult {
  if (result.status >= 400) return result;
  const checked =
    path === API_PATHS.capabilities
      ? validateCapabilitiesResponse(result.body)
      : path === API_PATHS.turn
        ? validateTurnResponse(result.body)
        : path === API_PATHS.extract
          ? validateExtractResponse(result.body)
          : validateGenerateResponse(result.body);
  if (checked.ok) return result;
  return { status: 503, body: errorEnvelope('server-unavailable', SAFE_MESSAGES['server-unavailable']) };
}

/** Route one request to its pure handler. Exported so tests exercise routing without a socket. */
export async function route(
  deps: ApiDeps,
  method: string,
  path: string,
  body: unknown,
): Promise<HandlerResult> {
  if (method === 'GET' && path === API_PATHS.capabilities) {
    return checkOutbound(path, handleCapabilities(deps));
  }
  if (method === 'POST' && path === API_PATHS.turn) {
    return checkOutbound(path, await handleTurn(deps, body));
  }
  if (method === 'POST' && path === API_PATHS.extract) {
    return checkOutbound(path, await handleExtract(deps, body));
  }
  if (method === 'POST' && path === API_PATHS.generate) {
    return checkOutbound(path, await handleGenerate(deps, body));
  }
  return { status: 404, body: errorEnvelope('bad-request', 'No such endpoint on the local API server.') };
}

function send(res: ServerResponse, result: HandlerResult): void {
  const payload = JSON.stringify(result.body);
  res.writeHead(result.status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    // Deliberately NO Access-Control-Allow-Origin: same-origin through the Vite proxy only.
    'cache-control': 'no-store',
  });
  res.end(payload);
}

export function createApiServer(deps: ApiDeps): Server {
  return createServer((req, res) => {
    void (async () => {
      const path = (req.url ?? '').split('?')[0];
      const method = req.method ?? 'GET';

      let body: unknown;
      if (method === 'POST') {
        const raw = await readBody(req);
        if (!raw.ok) {
          send(res, { status: raw.code === 'too-large' ? 413 : 400, body: errorEnvelope(raw.code, SAFE_MESSAGES[raw.code]) });
          return;
        }
        try {
          body = JSON.parse(raw.text) as unknown;
        } catch {
          // Malformed JSON is an ordinary answer, never a process fault.
          send(res, { status: 400, body: errorEnvelope('bad-request', 'The request body was not valid JSON.') });
          return;
        }
      }

      try {
        send(res, await route(deps, method, path, body));
      } catch {
        // Last-resort guard: an unexpected fault answers with the redacted envelope and the server
        // stays up. Nothing about the exception crosses the boundary.
        send(res, { status: 503, body: errorEnvelope('server-unavailable', SAFE_MESSAGES['server-unavailable']) });
      }
    })();
  });
}

export interface ListenOptions {
  host?: string;
  port?: number;
}

/** Start listening on loopback. Rejects (never falls back to another port) when the port is taken. */
export function listen(server: Server, opts: ListenOptions = {}): Promise<{ host: string; port: number }> {
  const host = opts.host ?? API_HOST;
  const port = opts.port ?? API_PORT;
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve({ host, port }));
  });
}
