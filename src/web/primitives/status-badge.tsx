// Theme-neutral StatusBadge primitive. The WORD carries the meaning (passed in from the presentation
// model's honesty wording — never re-typed here); the glyph is decorative reinforcement; colour is a
// third, optional reinforcement via data-status tokens. Meaning is NEVER colour-only.

export interface StatusBadgeProps {
  status: 'satisfied' | 'violated' | 'unknown';
  /** The honesty verdict word from the presentation model (met / not met / not determined). */
  word: string;
}

const GLYPH: Record<StatusBadgeProps['status'], string> = {
  satisfied: '◆',
  violated: '✕',
  unknown: '?',
};

export function StatusBadge({ status, word }: StatusBadgeProps) {
  return (
    <span className="fx-badge" data-status={status}>
      <span aria-hidden="true">{GLYPH[status]}</span>
      {word}
    </span>
  );
}
