---
name: local-web-review
description: Start the Fabricius Engine local web interface for an operator UX-review session — verify the environment, launch the dev server on the fixed port 5176 with visible evidence, and walk the operator through the UX-review checklist with screenshots. Use when the operator asks to run, review, or screenshot the local web UI.
---

# local-web-review

Operational skill for UX-review sessions of the Fabricius Engine local web interface. This skill is
about RUNNING the interface safely and reviewing it — it contains no product architecture, styling
decisions, or implementation instructions (those live in the repository contract files and PRs).

## Before any manual review — the automated tier runs FIRST

0. **Run `npm run acceptance:keyless` before requesting a manual browser review** (see the
   `operator-acceptance` skill): the deterministic Playwright suite over the real stack covers the
   mechanical half of the checklist below. Summarize its evidence FIRST (scenario count, pass/fail,
   duration, exact failures). Then request the manual walk ONLY for: changed behavior not
   represented by a replay scenario, major UX changes, model or prompt changes, new safety behavior,
   or release candidates. **A failed automated scenario is never bypassed by a screenshot
   approval** — fix it (or update the scenario with recorded reasoning) before any review sign-off.
   Paid live-provider tests remain a separate, explicitly operator-authorized tier.

## Preconditions — verify, never assume

1. **Repository:** `git remote get-url origin` must match `Typheous1979/FabriciusEngine`. If not,
   stop — wrong workspace.
2. **Dependencies:** `node_modules/.bin/vite` must exist (run `npm ci` if missing — it is the
   sanctioned install command).
3. **Ports 5176 and 5177 must be free.** Check before starting (e.g. read `/proc/net/tcp*` for port
   `1438` / `1439` hex, or `ss -tlnp | grep -E '5176|5177'` where available). If either is occupied:
   - identify the owning process where the environment permits (`/proc/*/cmdline` scan);
   - report it to the operator and STOP.
   - **NEVER kill an existing process without explicit operator approval.** Both ports are fixed by
     design (`strictPort` for Vite; the API server refuses to drift too) — do not work around them
     with another port; dynamic ports break the dev container forward and the operator instructions.
     `npm run web:live` enforces this itself: it fails on an occupied port rather than clearing it.

## Choose the runtime EXPLICITLY — never let one stand in for the other

4. Ask the operator which runtime this review is for, and start exactly that one:
   - **`npm run web:live`** — the real local engine. Needs `ANTHROPIC_API_KEY` in the environment
     (never on the command line in shared output, never echoed, never written to a file). It starts
     the loopback API server on 127.0.0.1:5177 AND Vite on 0.0.0.0:5176 and supervises both.
   - **`npm run web`** — the offline demonstration: a fixed scenario, no key, no network.
   - Debugging halves: `npm run serve` (API only), `npm run web` (Vite only).
5. **A live run that fails is reported as failed.** If the API server is unreachable or has no key,
   the page says so — do NOT restart in demonstration mode and describe the result as a live check.

## Start the server — visibly, with evidence

6. Run the chosen command in a way the output stays visible (foreground or tee'd to a log the
   operator can see). Configuration is source-of-truth in `vite.config.ts` and `src/api/contract.ts` —
   pass NO extra flags.
7. **Readiness evidence:** confirm vite prints `ready` and serves on **0.0.0.0:5176** (the Network
   line shows the container address on port 5176). For a live run also confirm the API line
   `Fabricius API server ready on http://127.0.0.1:5177` and whether it reported the provider key as
   configured. Quote that output. **Never quote or echo the key itself.**
8. **Never claim the page loaded unless startup evidence confirms it.** "VITE ready on 5176" is
   server-boot evidence; an actual page load needs the operator's browser (or an HTTP response) —
   report exactly which of these you observed, no more.
9. The dev container forwards 5176 ("Fabricius Web") and opens the browser automatically when the
   environment supports it. If no browser opens, tell the operator: **VS Code Ports panel → port
   5176 → Open in Browser.** If the forward is missing, the container likely needs a one-time
   "Reopen in Container" / rebuild (the forward is declared in `.devcontainer/devcontainer.json`).

## UX-review checklist — walk the operator through all of it

- **Runtime banner** — the conversation screen names the runtime it actually is: "Offline
  demonstration — <scenario>" or "Local live engine — model <id>". A live run must never be labelled
  as a demonstration, and a demonstration must never be reviewed as if it were live.
- **Conversation** — send a message, see the assistant reply, transcript readable. In a live run this
  is a REAL metered model call: keep the walk short and deliberate.
- **Requirements Review** — every field visible (purpose, controller, supply, functions+counts,
  constraints, unresolved callout, original wording); back navigation works.
- **Design Result** — all sections present (parts, connections, withheld power, omitted,
  not-representable, structural checks, what was not checked); back navigation works.
- **Responsive width** — narrow the window; no horizontal scroll of the page body; sections reflow.
- **Keyboard navigation** — Tab reaches skip link first, then all controls; focus is always visible;
  screen transitions move focus to the new screen's heading.
- **Browser-console errors** — open devtools; the console must be free of errors during the full
  three-state walk.
- **Honest failure (live only)** — with the transcript non-empty, stop the API server (Ctrl-C in its
  terminal, or let the supervisor stop it) and trigger a request: the page must report the failure
  plainly, keep the whole conversation, and NOT fall back to the demonstration. Restart and continue.
- **No credential in the page (live only)** — in devtools, confirm no request carries an
  Authorization or x-api-key header and no key value appears in the page source or network payloads.

## Deliverables

10. Request **screenshots of the three product states** (Conversation, Requirements Review, Design
   Result) from the operator for consultant review, plus any console errors seen.
11. Report findings factually: what was observed, what was not exercised, and any deviation — never
   "looks good" without the checklist evidence.

## Shutdown

12. When the session ends, stop only the processes THIS skill started, never other processes. For a
    live run, Ctrl-C on the supervisor stops BOTH children — that is the intended shutdown; do not
    kill the children individually. Leave the operator's own servers alone.
