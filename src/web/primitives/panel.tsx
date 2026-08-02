// Theme-neutral Panel primitive — a labelled region (section) so every product block is a landmark
// screen-reader users can navigate. Heading text IS the accessible name.

import type { ReactNode } from 'react';
import { SectionHeading } from './section-heading';

export interface PanelProps {
  heading: string;
  headingLevel?: 2 | 3;
  children: ReactNode;
}

export function Panel({ heading, headingLevel = 3, children }: PanelProps) {
  return (
    <section className="fx-panel" aria-label={heading}>
      <SectionHeading level={headingLevel}>{heading}</SectionHeading>
      {children}
    </section>
  );
}
