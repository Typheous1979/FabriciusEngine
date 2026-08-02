// Theme-neutral Panel primitive — a labelled region (section) so every product block is a landmark
// screen-reader users can navigate. Heading text IS the accessible name. `tone` marks attention /
// blocked panels via data attribute (colour comes from tokens; meaning NEVER colour-alone — callers
// pair tone with explicit wording). `variant="quiet"` renders without the boxed surface for varied
// composition (not every section is an identical outlined box).

import type { ReactNode } from 'react';
import { SectionHeading } from './section-heading';

export interface PanelProps {
  heading: string;
  headingLevel?: 2 | 3;
  tone?: 'attention' | 'blocked';
  variant?: 'quiet';
  children: ReactNode;
}

export function Panel({ heading, headingLevel = 3, tone, variant, children }: PanelProps) {
  return (
    <section className="fx-panel" data-tone={tone} data-variant={variant} aria-label={heading}>
      <SectionHeading level={headingLevel}>{heading}</SectionHeading>
      {children}
    </section>
  );
}
