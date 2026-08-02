// The ONE failure type crossing the web runtime boundary. Both runtimes (offline demo, server-backed
// local-live) reject with this, so the shell handles every failure the same way: keep the transcript,
// name what failed in the closed error vocabulary, and never claim success.
//
// It carries a CODE, not a provider message: the shell renders novice copy keyed by the code
// (src/web/ui-copy.ts) and shows the server's authored sentence as the detail. Nothing here can carry a
// credential, a provider payload, or a stack trace — the code vocabulary is closed and the message is
// authored server-side (contract.SAFE_MESSAGES) or by the honesty layer.

import type { ApiErrorCode, ContinuationState } from '../api/contract';

export class RuntimeFailure extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
    /** Recoverable failures (#47/#49 extraction) carry the state to continue from — never a reset. */
    readonly state?: ContinuationState,
    /** The values extraction rejected, when the failure named them. */
    readonly invalidTags?: string[],
  ) {
    super(message);
    this.name = 'RuntimeFailure';
  }
}

/** Narrow any thrown value to a RuntimeFailure without ever surfacing a foreign error's text. */
export function asRuntimeFailure(err: unknown, fallbackCode: ApiErrorCode, fallbackMessage: string): RuntimeFailure {
  return err instanceof RuntimeFailure ? err : new RuntimeFailure(fallbackCode, fallbackMessage);
}
