// The browser's API client — the ONLY web module that speaks HTTP. It consumes the SHARED contract
// (types, validators, limits, error vocabulary); there is no client-side copy of any schema.
//
// `fetch` is INJECTED. That is what makes every behavior below provable without a socket: unreachable
// server, malformed response, oversized payload, redacted provider failure, and the recoverable
// extraction path are all deterministic tests over a stub.
//
// The client sends and receives ONLY what the contract describes. It never sets an Authorization
// header, never reads a key from anywhere (the browser has none), and never logs a request body.

import {
  API_PATHS,
  MAX_BODY_BYTES,
  SAFE_MESSAGES,
  validateCapabilitiesResponse,
  validateErrorEnvelope,
  validateExtractResponse,
  validateGenerateResponse,
  validateTurnResponse,
  type CapabilitiesResponse,
  type ContinuationState,
  type ExtractResponse,
  type GenerateResponse,
  type TurnResponse,
  type Validated,
} from '../../api/contract';
import type { Requirements } from '../../shared/models/requirements';
import { RuntimeFailure } from '../runtime-failure';

/** The injectable fetch seam — structurally the browser's `fetch`, so the real one drops straight in. */
export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ApiClientOptions {
  fetchFn: FetchLike;
}

async function readJson(res: Response): Promise<unknown> {
  try {
    return (await res.json()) as unknown;
  } catch {
    return undefined;
  }
}

/** Turn any non-2xx answer into a RuntimeFailure carrying the SERVER's code, never a guess. */
function failureFrom(payload: unknown): RuntimeFailure {
  const envelope = validateErrorEnvelope(payload);
  if (!envelope.ok) {
    return new RuntimeFailure('server-unavailable', SAFE_MESSAGES['server-unavailable']);
  }
  return new RuntimeFailure(
    envelope.value.error.code,
    envelope.value.error.message,
    envelope.value.state,
    envelope.value.invalidTags,
  );
}

export class ApiClient {
  private readonly fetchFn: FetchLike;

  constructor(options: ApiClientOptions) {
    this.fetchFn = options.fetchFn;
  }

  async capabilities(): Promise<CapabilitiesResponse> {
    return this.get(API_PATHS.capabilities, validateCapabilitiesResponse);
  }

  async turn(state: ContinuationState): Promise<TurnResponse> {
    return this.post(API_PATHS.turn, { state }, validateTurnResponse);
  }

  async extract(state: ContinuationState): Promise<ExtractResponse> {
    return this.post(API_PATHS.extract, { state }, validateExtractResponse);
  }

  async generate(requirements: Requirements, state: ContinuationState): Promise<GenerateResponse> {
    return this.post(API_PATHS.generate, { requirements, state }, validateGenerateResponse);
  }

  private async get<T>(path: string, validate: (v: unknown) => Validated<T>): Promise<T> {
    let res: Response;
    try {
      res = await this.fetchFn(path, { method: 'GET', headers: { accept: 'application/json' } });
    } catch {
      // The server is not there at all. NEVER silently fall back to the offline demonstration.
      throw new RuntimeFailure('server-unavailable', SAFE_MESSAGES['server-unavailable']);
    }
    const payload = await readJson(res);
    if (!res.ok) throw failureFrom(payload);
    const checked = validate(payload);
    if (!checked.ok) throw new RuntimeFailure(checked.code, checked.message);
    return checked.value;
  }

  private async post<T>(path: string, body: unknown, validate: (v: unknown) => Validated<T>): Promise<T> {
    const payload = JSON.stringify(body);
    // Refuse locally rather than making the server refuse — the shared limit, enforced on both sides.
    if (new TextEncoder().encode(payload).length > MAX_BODY_BYTES) {
      throw new RuntimeFailure('too-large', SAFE_MESSAGES['too-large']);
    }
    let res: Response;
    try {
      res = await this.fetchFn(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: payload,
      });
    } catch {
      throw new RuntimeFailure('server-unavailable', SAFE_MESSAGES['server-unavailable']);
    }
    const responseBody = await readJson(res);
    if (!res.ok) throw failureFrom(responseBody);
    const checked = validate(responseBody);
    if (!checked.ok) throw new RuntimeFailure(checked.code, checked.message);
    return checked.value;
  }
}
