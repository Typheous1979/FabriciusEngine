# ADR-0012: CLAUDE.md is the canonical autonomy-policy file
Status: Accepted (2026-06-15)

## Context
Claude Code auto-loads `CLAUDE.md`, not `AGENTS.md`. v1 is built with a single tool (Claude Code). The
autonomy policy must reliably reach the loop on every run.

## Decision
The autonomy policy lives in **CLAUDE.md** (canonical, auto-loaded). `AGENTS.md` is **deferred** (YAGNI).
If cross-tool support is later needed, add `AGENTS.md` as a **symlink** to `CLAUDE.md`
(`ln -s CLAUDE.md AGENTS.md`) so both tools read identical content.

## Consequences
- One source of truth, auto-loaded — no drift between two policy files.
- Revisit if a second agent tool enters the workflow.
