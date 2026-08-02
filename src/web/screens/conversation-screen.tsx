// Conversation screen (Phase 1 UX repair) — truthful about the runtime: an offline demo is labelled
// as exactly that, offers its guided scenario choices, and REJECTS unsupported free-form input with
// the operator-specified message (typed text preserved — never a fabricated reply, never false
// project content). User and assistant messages are visually distinct via layout, labels, and
// surface treatment — not colour alone. Pure presentational: async orchestration lives in the shell.

import { useState } from 'react';
import type { FormEvent } from 'react';
import type { TranscriptTurn } from '../../modules/conversation/conversation-module';
import { Button } from '../primitives/button';
import { TextInput } from '../primitives/text-input';
import { SectionHeading } from '../primitives/section-heading';
import { EmptyState } from '../primitives/empty-state';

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
  headingRef?: (el: HTMLHeadingElement | null) => void;
  onSend(content: string): void;
  onReview(): void;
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
  headingRef,
  onSend,
  onReview,
}: ConversationScreenProps) {
  const [draft, setDraft] = useState('');
  const [rejection, setRejection] = useState<string | null>(null);

  function accept(content: string) {
    setRejection(null);
    setDraft('');
    onSend(content);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const content = draft.trim();
    if (content === '' || busy) {
      return;
    }
    if (!freeFormSupported && !guidedReplies.includes(content)) {
      // No fabricated response, no false project content. The typed text stays visible in the input.
      setRejection(rejectionText);
      return;
    }
    accept(content);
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

      {turns.length === 0 ? (
        <EmptyState>No messages yet — start with a guided choice below.</EmptyState>
      ) : (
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
      )}

      {guidedReplies.length > 0 && (
        <div className="fx-guided" role="group" aria-label="guided scenario choices">
          <p className="fx-note">Guided choices for this scenario:</p>
          {guidedReplies.map((choice) => (
            <Button key={choice} variant="quiet" disabled={busy} onClick={() => accept(choice)}>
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
          <Button type="submit" variant="primary" disabled={busy}>
            Send
          </Button>{' '}
          <Button onClick={onReview} disabled={busy || turns.length === 0}>
            Review requirements
          </Button>
        </p>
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
