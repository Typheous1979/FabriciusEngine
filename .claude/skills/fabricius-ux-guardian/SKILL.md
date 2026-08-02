---
name: fabricius-ux-guardian
description: Binding rules for ALL Fabricius Engine UX work — truthfulness before polish, generation blocking on contradictions and critical unknowns, honesty-surface prominence, theme decoupling, accessibility over aesthetics, and mandatory operator browser review. Use BEFORE designing, implementing, restyling, or reviewing any part of the web interface, and to judge whether a UX change must be rejected.
---

# fabricius-ux-guardian

The product renders an UNVERIFIED suggestion from an honest-but-bounded engine. Every UX decision is
judged against one question first: does the screen tell the truth about what the engine did, did not,
and could not do? These rules bind future UX increments; they are operational, not styling advice.

## Truthfulness (rules 1–3)

1. **Truth before visual polish.** An honest ugly screen beats a polished misleading one; polish work
   never lands ahead of an unfixed truth defect.
2. **Never let a fixed/scripted demo masquerade as general free-form AI.** When the runtime is
   scripted or deterministic, the interface must say so plainly where the user converses.
3. **Never label synthesized summaries as the user's original wording.** Only text the schema/session
   actually carries verbatim may sit under an "your words" style heading; engine-derived text is
   labeled as the engine's.

## Generation blocking (rules 4–5)

4. **A contradicted interpretation blocks generation.** When the user rejects the engine's
   interpretation, generating is disabled until the contradiction is resolved in conversation — never
   generate over the user's objection.
5. **Critical unresolved power/controller information blocks generation** — unless a future
   operator-ratified policy explicitly permits generating anyway. Until that ratification exists,
   block and say why in novice words.

## Hierarchy of information (rules 6–8)

6. **Novice-readable explanations come first** — before internal tags, refdes/references, or
   structural-check terminology. Progressive disclosure: advanced technical detail is available,
   never the opening experience.
7. **Required actions and blocked conditions render before BOM and wiring detail.**
8. **Omissions, substitutions, unknowns, and withheld connections are visually distinct and plainly
   named** — never folded into success styling, never below the fold of the things they qualify.

## Non-negotiable review gate (rule 9)

9. **Automated tests cannot grant UX approval.** Operator browser review is required before merge of
   any UX change: Conversation, Requirements Review, Design Result, at approximately 1440 px,
   1024 px, and 768 px widths, plus keyboard flow and browser-console errors (use the
   local-web-review skill to run the session).

## Theme decoupling (rule 10)

10. **Cyberpunk styling stays replaceable:** product components consume semantic tokens only; no
    cyberpunk-specific values or terminology in business components; the neutral theme must keep
    working with zero component changes.

## Accessibility outranks theme (rule 11)

11. WCAG AA target contrast; full keyboard navigation; visible focus; reduced-motion support; no
    status conveyed by colour alone. A theme value that breaks any of these loses.

## Visual direction (rule 13 — direction, not license)

Industrial cyberpunk INSTRUMENTATION, not a generic dark admin panel: readable sans-serif body text;
display typography sparingly; strong information hierarchy; restrained cyan accent; **amber for
unresolved**; **magenta/red for blocked or violated**; limited glow and animation; progressive
disclosure for advanced technical details.

## REJECT a UX implementation when (rule 14)

- the screen **misrepresents** engine capability (including a demo posing as general AI);
- generation proceeds after a contradicted interpretation;
- severe findings are visually **buried** (styled below or quieter than decoration);
- raw internal data is presented as the primary novice experience;
- styling changes **duplicate** domain or honesty logic (wording and derivations stay single-sourced
  in the presentation layer — a stylesheet or component must never re-type them).

Rejection is stated with the violated rule number and the observed evidence; fixes re-enter through
the same gate.
