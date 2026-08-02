// Theme-neutral SectionHeading primitive. tabIndex -1 lets the shell move keyboard focus to a screen's
// heading on state transitions (focus is managed, visible, and announced).

import type { ReactNode, Ref } from 'react';

export interface SectionHeadingProps {
  level?: 2 | 3;
  children: ReactNode;
  headingRef?: Ref<HTMLHeadingElement>;
  focusable?: boolean;
}

export function SectionHeading({ level = 3, children, headingRef, focusable }: SectionHeadingProps) {
  const Tag = level === 2 ? 'h2' : 'h3';
  return (
    <Tag className="fx-section-heading" ref={headingRef} tabIndex={focusable ? -1 : undefined}>
      {children}
    </Tag>
  );
}
