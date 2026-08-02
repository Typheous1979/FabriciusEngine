// Conversation screen (Phase 1 UX Foundation) — the transcript, one labelled message input, and the
// two actions (Send / Review requirements). Pure presentational: async orchestration lives in the
// shell; runtime implementations arrive only through the injected boundary there.

import { useState } from 'react';
import type { FormEvent } from 'react';
import type { TranscriptTurn } from '../../modules/conversation/conversation-module';
import { Button } from '../primitives/button';
import { TextInput } from '../primitives/text-input';
import { SectionHeading } from '../primitives/section-heading';
import { EmptyState } from '../primitives/empty-state';

export interface ConversationScreenProps {
  turns: TranscriptTurn[];
  busy: boolean;
  error?: string;
  headingRef?: (el: HTMLHeadingElement | null) => void;
  onSend(content: string): void;
  onReview(): void;
}

export function ConversationScreen({ turns, busy, error, headingRef, onSend, onReview }: ConversationScreenProps) {
  const [draft, setDraft] = useState('');

  function submit(e: FormEvent) {
    e.preventDefault();
    const content = draft.trim();
    if (content === '' || busy) {
      return;
    }
    setDraft('');
    onSend(content);
  }

  return (
    <section aria-label="Conversation">
      <SectionHeading level={2} focusable headingRef={headingRef}>
        Conversation
      </SectionHeading>

      {turns.length === 0 ? (
        <EmptyState>No messages yet — describe the project you want to build.</EmptyState>
      ) : (
        <ol className="fx-transcript" aria-label="conversation transcript">
          {turns.map((t, i) => (
            <li key={i} data-role={t.role}>
              <strong>{t.role}:</strong> {t.content}
            </li>
          ))}
        </ol>
      )}

      <form onSubmit={submit}>
        <TextInput
          label="Your message"
          value={draft}
          onChange={setDraft}
          placeholder="e.g. a bike GPS tracker with a button, on an Arduino Uno"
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

      {error !== undefined && <p role="alert">{error}</p>}
    </section>
  );
}
