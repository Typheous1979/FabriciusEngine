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
