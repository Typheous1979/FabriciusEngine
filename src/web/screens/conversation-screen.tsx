// Conversation screen (Phase 1 UX repair; pending-turn UX for local-live) — truthful about the
// runtime: an offline demo is labelled as exactly that, offers its guided scenario choices, and
// REJECTS unsupported free-form input with the operator-specified message (typed text preserved —
// never a fabricated reply, never false project content). User and assistant messages are visually
// distinct via layout, labels, and surface treatment — not colour alone.
//
// PENDING TURNS (local-live only — the shell passes `pending` for the live runtime and never for the
// demo): a submitted message renders immediately as a pending turn, VISUALLY part of the conversation
// but STRUCTURALLY apart from the committed transcript list — the committed record only ever comes
// from the server. While pending: the provider-neutral thinking status and a client-side ELAPSED
// timer (seconds only; never a percentage, never an estimate). On failure the text stays, marked
// failed with the honest error and a Retry. Pure presentational: async orchestration lives in the shell.

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { TranscriptTurn } from '../../modules/conversation/conversation-module';
import { Button } from '../primitives/button';
import { TextInput } from '../primitives/text-input';
import { SectionHeading } from '../primitives/section-heading';
import { EmptyState } from '../primitives/empty-state';
import { PENDING_THINKING_STATUS, PENDING_RETRY_ACTION } from '../ui-copy';

/**
 * What the runtime IS, rendered where the operator converses. Both runtimes declare one: the offline
 * demonstration names its fixed scenario, the local-live engine names its model and — when no provider
 * key is configured — says so in the attention tone instead of leaving the operator to discover it by
 * failure. The banner is never absent: an unlabelled conversation surface is the masquerade this
 * product forbids.
 */
export interface RuntimeBanner {
  title: string; // "Offline demonstration — Bike GPS Tracker" / "Local live engine — model …"
  description: string;
  explanation: string;
  tone: 'info' | 'attention';
}

/** The pending turn as the SCREEN sees it — copy composed by the shell, no error codes down here. */
export interface PendingTurnView {
  content: string;
  status: 'pending' | 'failed';
  /** ms epoch at submission — drives the elapsed display. */
  startedAt: number;
  /** The composed honest failure line, present exactly when status is 'failed'. */
  errorText?: string;
}

export interface ConversationScreenProps {
  turns: TranscriptTurn[];
  busy: boolean;
  error?: string;
  runtimeBanner: RuntimeBanner;
  guidedReplies: string[];
  freeFormSupported: boolean;
  /** The exact inline message shown when free-form input is rejected (composed by the shell). */
  rejectionText: string;
  interpretationContradicted: boolean;
  /** True when the runtime cannot do conversational work at all (e.g. the server has no provider key).
   *  Both actions are disabled — the interface never offers work the runtime cannot perform. */
  controlsDisabled?: boolean;
  /** The short reason rendered beside the disabled controls. Required whenever they are disabled. */
  controlsDisabledReason?: string;
  /** Local-live optimism: submission clears the input immediately (the text lives on as the visible
   *  pending turn). Absent/false = the demo behaviour: clear only once the runtime confirmed. */
  optimistic?: boolean;
  /** SERVER-AUTHORITATIVE handoff availability: false disables Review requirements outright. */
  reviewAvailable?: boolean;
  /** Server-declared completion handoff: visually emphasize Review requirements as the next action. */
  reviewEmphasized?: boolean;
  /** The in-flight or failed turn (local-live only). */
  pending?: PendingTurnView;
  headingRef?: (el: HTMLHeadingElement | null) => void;
  /** Resolves TRUE only when the message was actually delivered. In non-optimistic mode a false
   *  result keeps the typed text as an unsent draft; in optimistic mode the pending turn carries it. */
  onSend(content: string): Promise<boolean>;
  /** Retry the failed pending turn (local-live only). */
  onRetry?(): void;
  onReview(): void;
}

/**
 * Client-side elapsed seconds for a pending turn. Elapsed time ONLY — deliberately no spinner, no
 * progress bar, no estimate: nothing here may imply the runtime knows how long is left. The interval
 * is cleared on unmount (which covers success, failure re-render into the failed branch, and
 * navigation). Reduced motion: the counter ticks every 5s instead of every second. Accessibility:
 * the value is visual only (aria-hidden) so no live region updates every second — the thinking
 * status itself is the announced part, and it never changes while pending.
 */
function ElapsedSeconds({ startedAt }: { startedAt: number }) {
  const seconds = () => Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  const [elapsed, setElapsed] = useState(seconds);
  useEffect(() => {
    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    const id = setInterval(tick, reduced ? 5000 : 1000);
    return () => clearInterval(id);
  }, [startedAt]);
  return (
    <span data-testid="pending-elapsed" aria-hidden="true" className="fx-note">
      {elapsed}s
    </span>
  );
}

export function ConversationScreen({
  turns,
  busy,
  error,
  runtimeBanner,
  guidedReplies,
  freeFormSupported,
  rejectionText,
  interpretationContradicted,
  controlsDisabled = false,
  controlsDisabledReason,
  optimistic = false,
  reviewEmphasized = false,
  reviewAvailable = true,
  pending,
  headingRef,
  onSend,
  onRetry,
  onReview,
}: ConversationScreenProps) {
  const [draft, setDraft] = useState('');
  const [rejection, setRejection] = useState<string | null>(null);

  async function accept(content: string) {
    setRejection(null);
    if (optimistic) {
      // The text moves into the visible pending turn the moment it is submitted — clearing the input
      // does not lose it, and keeping it would show it twice.
      setDraft('');
      void onSend(content);
      return;
    }
    // Demo behaviour unchanged: the draft is cleared ONLY once the runtime confirms delivery.
    if (await onSend(content)) {
      setDraft('');
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const content = draft.trim();
    // A disabled runtime submits nothing: no request, no pending turn, no state change. The draft
    // stays exactly where it is. `busy` also blocks duplicate submission while a turn is pending.
    if (content === '' || busy || controlsDisabled) {
      return;
    }
    if (!freeFormSupported && !guidedReplies.includes(content)) {
      // No fabricated response, no false project content. The typed text stays visible in the input.
      setRejection(rejectionText);
      return;
    }
    void accept(content);
  }

  return (
    <section aria-label="Conversation">
      <SectionHeading level={2} focusable headingRef={headingRef}>
        Conversation
      </SectionHeading>

      <aside className="fx-demo-banner" aria-label="runtime mode" data-tone={runtimeBanner.tone}>
        <p className="fx-demo-banner-title">{runtimeBanner.title}</p>
        <p className="fx-note">
          {runtimeBanner.explanation} {runtimeBanner.description}
        </p>
      </aside>

      {interpretationContradicted && (
        <p className="fx-callout" data-tone="attention" role="status">
          You said the interpreted project was not yours. Continue the conversation, then review the
          requirements again — generation stays off until then.
        </p>
      )}

      {turns.length === 0 && pending === undefined ? (
        <EmptyState>No messages yet — start with a guided choice below.</EmptyState>
      ) : (
        turns.length > 0 && (
          <ol className="fx-transcript" aria-label="conversation transcript">
            {turns.map((t, i) => (
              <li key={i} data-role={t.role}>
                <span className="fx-msg-tag" aria-hidden="true">
                  {t.role === 'user' ? '▸' : '◂'}
                </span>
                <span className="fx-msg-author">{t.role === 'user' ? 'You' : 'Fabricius'}</span>
                <p className="fx-msg-body">{t.content}</p>
              </li>
            ))}
          </ol>
        )
      )}

      {pending !== undefined && (
        // The pending turn: visually a user message, structurally OUTSIDE the committed transcript
        // list above — the committed record only ever comes from the server.
        <div
          className="fx-transcript"
          data-testid="pending-turn"
          data-role="user"
          data-status={pending.status}
        >
          <span className="fx-msg-tag" aria-hidden="true">
            ▸
          </span>
          <span className="fx-msg-author">You</span>
          <p className="fx-msg-body">{pending.content}</p>
          {pending.status === 'pending' ? (
            <div className="fx-pending-indicator">
              <p role="status" className="fx-note">
                {PENDING_THINKING_STATUS}
              </p>
              <ElapsedSeconds startedAt={pending.startedAt} />
            </div>
          ) : (
            <div className="fx-pending-failed">
              {pending.errorText !== undefined && (
                <p role="alert" className="fx-callout" data-tone="attention">
                  {pending.errorText}
                </p>
              )}
              <Button onClick={() => onRetry?.()} disabled={busy || controlsDisabled}>
                {PENDING_RETRY_ACTION}
              </Button>
            </div>
          )}
        </div>
      )}

      {guidedReplies.length > 0 && (
        <div className="fx-guided" role="group" aria-label="guided scenario choices">
          <p className="fx-note">Guided choices for this scenario:</p>
          {guidedReplies.map((choice) => (
            <Button
              key={choice}
              variant="quiet"
              disabled={busy || controlsDisabled}
              onClick={() => void accept(choice)}
            >
              {choice}
            </Button>
          ))}
        </div>
      )}

      <form onSubmit={submit}>
        <TextInput
          label="Your message"
          value={draft}
          onChange={setDraft}
          placeholder={freeFormSupported ? 'Describe your project' : 'Type or pick a guided choice'}
          disabled={busy}
        />
        <p>
          <Button type="submit" variant="primary" disabled={busy || controlsDisabled}>
            Send
          </Button>{' '}
          <Button
            variant={reviewEmphasized ? 'primary' : undefined}
            onClick={onReview}
            disabled={busy || controlsDisabled || turns.length === 0 || !reviewAvailable}
          >
            Review requirements
          </Button>
        </p>
        {controlsDisabledReason !== undefined && (
          // Beside the actions it explains, in the attention tone — not a tooltip, not a footnote.
          <p className="fx-callout" data-tone="attention" role="status">
            {controlsDisabledReason}
          </p>
        )}
      </form>

      {rejection !== null && (
        <p role="status" className="fx-callout" data-tone="attention">
          {rejection}
        </p>
      )}
      {error !== undefined && <p role="alert">{error}</p>}
    </section>
  );
}
