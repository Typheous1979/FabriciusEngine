---
name: operator-acceptance
description: Run and interpret the keyless Playwright browser-acceptance tier (npm run acceptance:keyless) — the deterministic replay suite over the real Fabricius stack that replaces most repeated manual operator checks. Use BEFORE requesting any manual browser review, when validating a web/API/presentation change, or when deciding whether an operator walk is still required.
---

# operator-acceptance

Operational skill for the keyless browser-acceptance tier (issue #86). This tier drives the REAL
stack — real Chromium, real Vite, real API handlers, the shared contract, the real recommender and
presentation models — over reviewed replay fixtures. It is keyless and network-free by contract.

## Running the tier

1. **Install once per checkout:** `npm run acceptance:install` (the pinned Chromium binary). If
   `acceptance:keyless` reports the binary missing, run exactly that command — never a manual
   download, never a different browser.
2. **Run:** `npm run acceptance:keyless`. It must run KEYLESS: the harness refuses to start when any
   provider credential variable is present (run from a keyless shell, e.g.
   `env -u ANTHROPIC_API_KEY npm run acceptance:keyless`). Never work around the guard.
3. **Ports 5276/5277 (replay) and 5286/5287 (no-key) must be free.** An occupied port fails the run
   with a clear message. Identify the owner and report; **NEVER kill a process without explicit
   operator approval** — the operator stack's 5176/5177 are different ports and are never touched.
4. **Evidence:** on failure, Playwright writes screenshots and traces under `test-results/`
   (gitignored, diagnostic only). Quote the failing scenario name and assertion in any report;
   attach the screenshot path. On success there is no evidence directory — say so plainly.

## Interpreting results — the automation-first review contract

5. **Automated evidence is summarized FIRST.** Any review request to the operator opens with the
   acceptance result: scenario count, pass/fail, duration, and the exact failures if any.
6. **A failed automated scenario is never bypassed by a screenshot approval.** A red scenario is a
   defect or a stale test — fix the product or (only when the intended behavior genuinely changed)
   update the scenario IN THE SAME PR with the reasoning recorded. It is never "approved past".
7. **Manual operator browser review remains REQUIRED for** (fabricius-ux-guardian rule 9 stands):
   - changed behavior not represented by an existing replay scenario;
   - major UX changes (layout, navigation, theme, information hierarchy);
   - model or prompt changes;
   - new safety behavior (blockers, refusals, honesty surfaces);
   - release candidates.
   For everything else the green acceptance run replaces the repeated manual walk.
8. **Paid live-provider tests are a separate, explicitly authorized tier.** Nothing in this skill
   spends: the adversary suite and any env-keyed live test run only with the operator's explicit
   authorization, from an attended terminal, with the key outside this process.

## Changing the tier

9. Fixtures under `acceptance/fixtures/` are reviewed test evidence: small JSON, schema-validated
   at load and inside the canonical gate (tests/acceptance-fixtures.test.ts). Never paste real user
   transcripts or recorded provider responses into a fixture.
10. Never weaken a product gate to make a scenario pass — no test-mode bypasses in product code. If
    a scenario can only pass by changing product behavior, prompts, catalog data, safety logic, or
    API semantics, STOP and report the conflict to the operator instead of changing them.

## Conversation-efficiency invariants (feat/conversation-efficiency — binding for future work)

11. **No repeated semantic questions.** A topic the decision ledger records as decided or
    constrained is settled — conversation changes must keep the efficiency-fixture regression
    ceilings (tests/conversation-efficiency.test.ts) green: repeated-question count stays ZERO and
    question counts stay at or under the reviewed per-fixture ceilings. Raising a ceiling is a
    reviewed decision recorded in the PR, never a silent edit.
12. **Suggestions are provisional until accepted.** An assistant suggestion is a `proposal` in the
    carried ledger, promoted to a `decision` only by the person (a bare "yes"/"sounds good"
    resolves the most recent proposal deterministically — never by model interpretation alone).
13. **Explicit constraints take precedence.** User corrections and refusals override earlier
    suggestions, inferred defaults, and provisional values; superseded values must not reach
    Requirements Review. An active contradiction blocks ready-for-review until ONE targeted
    clarification resolves it — never a guessed resolution.
14. **No placeholder leakage.** Literal <UNKNOWN>/UNKNOWN/N/A/TBD must never be user-visible as a
    part name, requirement, note, omission entry, or reply (scrub + reply guard are product code;
    scenario m locks it end-to-end). Uncertainty is an absent optional value or a typed unresolved
    condition, never a placeholder and never a silent default.
15. **Automated replay evidence before manual review.** Any conversation/extraction change runs
    `npm run acceptance:keyless` (scenarios i–s cover the efficiency, deadlock, and power
    representation contracts) and the unit suite BEFORE requesting a manual walk, and — because
    prompts/extraction are safety surfaces — a complete attended paid adversary run on the final
    head before merge. **Never debug a live review by repeated manual screenshotting**: reproduce
    the failure as a replay fixture first, then fix against it.
16. **A failed live review produces a sanitized diagnostic artifact**, not just a screenshot: the
    extracted Requirements, the decision-ledger state, and each blocker's code / ownership /
    subject / remediation — with no provider secrets and no full transcript by default. That
    artifact is what a fix and its regression test are built from (tracked by the Conversational
    Preflight and Diagnostic Capture issue).
17. **Route by blocker ownership, and say which one you are looking at:**
    - *conversation-resolvable* → the person can answer it; ONE targeted question, asked once;
    - *catalog-resolvable* → more conversation can never fix it; log the gap and proceed to
      Requirements Review;
    - *design-incompatible* → the arrangement itself cannot work; explain it and offer only
      alternatives that pass the deterministic check.
18. **Requirements Review stays authoritative.** The conversation never decides safety, never
    describes an unverified electrical arrangement as safe/suitable/finalized/"will work", and
    never treats a controller FAMILY as an exact part — part-specific limits require exact
    identity.
19. **Never auto-correct the catalog, the deterministic rules, the prompts, or the user's stated
    requirements** to make a review pass. Each is a human-approved change; a test or fixture that
    can only pass by mutating one of them is a finding to report, not a thing to edit.
