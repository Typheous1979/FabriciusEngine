// Theme-neutral EmptyState primitive — an honest "(none)" that keeps every section VISIBLY present
// (an absent section reads as "nothing to say"; an explicit empty reads as "checked, none").

import type { ReactNode } from 'react';

export interface EmptyStateProps {
  children?: ReactNode;
}

export function EmptyState({ children }: EmptyStateProps) {
  return <p className="fx-empty">{children ?? '(none)'}</p>;
}
