# PROGRESS — Fabricius Engine
_Loop-writable working memory. Updated every run._

**Current milestone:** M0 — Skeleton, contracts, schema.
**Last good tag:** _(none yet — M0 creates the first)_

## Done
- Repo initialized (git, `main` branch).
- M0 parametric-data realism check complete → ADR-0006: distributor APIs return sparse attribute-lists
  of unit-bearing strings (not typed fields); ToS prohibit persisting a parts DB; Digi-Key sandbox is
  available for the M4 spike.
- Durable contract instantiated: SPEC.md, ARCHITECTURE.md, ROADMAP.md, CLAUDE.md, evals/README.md,
  decisions/0001–0012.

## In progress
- M0 code scaffold: TS project (vitest, eslint, tsconfig, CI), the four interface contracts + fixtures,
  the four data models + JSON-schema validators + tests, the `ConversationModule` extraction test, the
  first release tag.

## Next
1. Scaffold the TS project + CI; green on an empty project.
2. Implement data models + validators + passing/failing tests (`Part` shaped per ADR-0006: attribute
   list + normalization layer).
3. Define interface contracts + fixture impls; fixture search returns a typed `Part[]`.
4. `ConversationModule` extraction test on a frozen transcript.
5. Tag `v0.0.1-m0`; demonstrate rollback.

## Blockers
- None.
