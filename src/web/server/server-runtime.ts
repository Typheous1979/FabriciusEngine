// The SERVER-BACKED runtime (local-live) — the second implementation of WebAppDependencies. It is a
// thin adapter over ApiClient: the engine runs in the local API server, so nothing here interprets
// requirements, ranks parts, or composes a presentation model. It carries state to the server and hands
// the server's canonical models back to the shell.
//
// This module is the composition area for the live runtime, exactly as demo/ is for the demonstration.
// It is NOT a bounded area — but it still imports no provider client and no CLI module: the only thing
// it knows how to do is speak the shared contract over an injected fetch.

import type { ContinuationState } from '../../api/contract';
import type { WebAppDependencies } from '../app-dependencies';
import { ApiClient, type FetchLike } from './api-client';

export interface ServerRuntimeOptions {
  fetchFn: FetchLike;
  /** The capabilities already fetched at bootstrap — the runtime never guesses them. */
  keyConfigured: boolean;
  model: string;
}

export function buildServerWebAppDependencies(options: ServerRuntimeOptions): WebAppDependencies {
  const client = new ApiClient({ fetchFn: options.fetchFn });

  return {
    capabilities: {
      mode: 'local-live',
      // The live engine interprets whatever the operator describes — that is the whole point of the
      // bridge, and it is declared truthfully rather than assumed by the screens.
      supportsFreeForm: true,
      keyConfigured: options.keyConfigured,
      model: options.model,
    },

    nextAssistantReply: async (state: ContinuationState) => {
      const response = await client.turn(state);
      return { reply: response.reply, state: response.state };
    },

    extractRequirements: async (state: ContinuationState) => {
      const response = await client.extract(state);
      return { requirements: response.requirements, review: response.review, state: response.state };
    },

    generate: async (requirements, state) => (await client.generate(requirements, state)).design,
  };
}

/**
 * Bootstrap: ask the server what it is. A failure here is reported as a failure — there is deliberately
 * NO fallback to the offline demonstration, which would tell the operator something false about their
 * project while looking like it worked.
 */
export async function loadServerCapabilities(
  fetchFn: FetchLike,
): Promise<{ ok: true; keyConfigured: boolean; model: string } | { ok: false; code: string; message: string }> {
  try {
    const caps = await new ApiClient({ fetchFn }).capabilities();
    return { ok: true, keyConfigured: caps.keyConfigured, model: caps.model };
  } catch (err) {
    const failure = err as { code?: string; message?: string };
    return {
      ok: false,
      code: failure.code ?? 'server-unavailable',
      message: failure.message ?? 'The local API server is not responding.',
    };
  }
}
