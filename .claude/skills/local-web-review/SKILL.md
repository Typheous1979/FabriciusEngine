---
name: local-web-review
description: Start the Fabricius Engine local web interface for an operator UX-review session — verify the environment, launch the dev server on the fixed port 5176 with visible evidence, and walk the operator through the UX-review checklist with screenshots. Use when the operator asks to run, review, or screenshot the local web UI.
---

# local-web-review

Operational skill for UX-review sessions of the Fabricius Engine local web interface. This skill is
about RUNNING the interface safely and reviewing it — it contains no product architecture, styling
decisions, or implementation instructions (those live in the repository contract files and PRs).

## Preconditions — verify, never assume

1. **Repository:** `git remote get-url origin` must match `Typheous1979/FabriciusEngine`. If not,
   stop — wrong workspace.
2. **Dependencies:** `node_modules/.bin/vite` must exist (run `npm ci` if missing — it is the
   sanctioned install command).
3. **Port 5176 must be free.** Check before starting (e.g. read `/proc/net/tcp*` for port `1438`
   hex, or `ss -tlnp | grep 5176` where available). If 5176 is occupied:
   - identify the owning process where the environment permits (`/proc/*/cmdline` scan);
   - report it to the operator and STOP.
   - **NEVER kill an existing process without explicit operator approval.** The port is fixed by
     design (`strictPort`) — do not work around it with another port; dynamic ports break the dev
     container forward and the operator instructions.

## Start the server — visibly, with evidence

4. Run `npm run web` in a way the output stays visible (foreground or tee'd to a log the operator
   can see). Configuration is source-of-truth in `vite.config.ts` — pass NO extra flags.
5. **Readiness evidence:** confirm vite prints `ready` and serves on **0.0.0.0:5176** (the Network
   line shows the container address on port 5176). Quote that output.
6. **Never claim the page loaded unless startup evidence confirms it.** "VITE ready on 5176" is
   server-boot evidence; an actual page load needs the operator's browser (or an HTTP response) —
   report exactly which of these you observed, no more.
7. The dev container forwards 5176 ("Fabricius Web") and opens the browser automatically when the
   environment supports it. If no browser opens, tell the operator: **VS Code Ports panel → port
   5176 → Open in Browser.** If the forward is missing, the container likely needs a one-time
   "Reopen in Container" / rebuild (the forward is declared in `.devcontainer/devcontainer.json`).

## UX-review checklist — walk the operator through all of it

- **Conversation** — send a message, see the assistant reply, transcript readable.
- **Requirements Review** — every field visible (purpose, controller, supply, functions+counts,
  constraints, unresolved callout, original wording); back navigation works.
- **Design Result** — all sections present (parts, connections, withheld power, omitted,
  not-representable, structural checks, what was not checked); back navigation works.
- **Responsive width** — narrow the window; no horizontal scroll of the page body; sections reflow.
- **Keyboard navigation** — Tab reaches skip link first, then all controls; focus is always visible;
  screen transitions move focus to the new screen's heading.
- **Browser-console errors** — open devtools; the console must be free of errors during the full
  three-state walk.

## Deliverables

8. Request **screenshots of the three product states** (Conversation, Requirements Review, Design
   Result) from the operator for consultant review, plus any console errors seen.
9. Report findings factually: what was observed, what was not exercised, and any deviation — never
   "looks good" without the checklist evidence.

## Shutdown

10. When the session ends, stop only the server THIS skill started (its own PID), never other
    processes. Leave the operator's own servers alone.
