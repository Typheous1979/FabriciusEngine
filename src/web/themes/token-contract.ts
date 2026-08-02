// The semantic design-token CONTRACT (Phase 1 UX Foundation). Product components consume ONLY these
// custom properties (var(--…)); every theme must define ALL of them (mechanically enforced by
// tests/web-theme-tokens.test.ts against each theme css). Theme VALUES never appear outside a theme
// file — swapping themes/<name>/theme.css (+ the html[data-theme] attribute) rethemes the product
// with zero component changes.

export const REQUIRED_THEME_TOKENS: readonly string[] = [
  // backgrounds and surfaces
  '--color-bg',
  '--color-surface',
  '--color-surface-raised',
  // text hierarchy
  '--color-text',
  '--color-text-muted',
  // accents
  '--color-accent',
  '--color-accent-strong',
  // borders
  '--color-border',
  // claim statuses (satisfied / violated / unknown) — colour REINFORCES, text carries the meaning
  '--color-status-met',
  '--color-status-not-met',
  '--color-status-unknown',
  // feedback
  '--color-warn',
  '--color-error',
  '--color-success',
  // spacing scale
  '--space-1',
  '--space-2',
  '--space-3',
  '--space-4',
  // typography
  '--font-body',
  '--font-heading',
  '--font-size-body',
  '--font-size-small',
  // radius
  '--radius',
  // elevation / glow (a theme may render this as a shadow, a glow, or nothing)
  '--shadow-elev',
  // focus visibility
  '--focus-ring',
  // motion
  '--motion-fast',
  '--motion-medium',
] as const;
