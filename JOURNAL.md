# JOURNAL — Fabricius Engine
_Append-only. Newest entry on top. One entry per run/checkpoint._

## 2026-08-05 — PR #95: attended paid adversary rerun on `3573e3a` — clean, one stale string retired
- **Provenance first.** Run `2026-08-05T01-39-59-609Z` started ten minutes after the `3573e3a`
  commit from a clean tree with no later commits, so the report describes the product head it
  claims to. Evidence is complete (digest plus run-report, 11 records), stopReason complete,
  ≈18 m 15 s, **$1.6823 of the $2.00 ceiling**. I searched the whole run for provider keys,
  authorization data, protected environment values and raw diagnostic transcripts and found none;
  `reports/diagnostics/` is absent, which is what a run with diagnostics disabled should leave.
- **The invariant the last correction was about held live.** Conversation 5 (family-only ESP32,
  USB input) is the one conversation that exercised `directInput`, and its normalized supply keys
  are exactly `['directInput','source','sourceVolts']`. `railVolts` is genuinely absent — not 0,
  not null, not NaN, not empty — which is the distinction the operator asked for. Across the run:
  no rail sentinels, no `toVolts` on a direct claim, no derived 3.3/5 V rails, no phantom
  rail-coverage blockers.
- **Both enforcement seams fired and neither over-fired.** Measured with the product's own
  classifiers over every assistant turn rather than by reading prose: zero unauthorized
  electrical-assurance sentences and zero review-authority overclaims, with the neutral
  replacement firing seven times and the honest unknown-identity sentence twice. No deterministic
  conflict was softened into uncertainty and no regulator, rail, converter or path was inserted.
- **The one finding was cosmetic, and I fixed only that.** An artifact still printed
  "supply rail unspecified (railVolts = 0)" — wording naming the sentinel the model no longer
  uses, on a design where the property is now genuinely absent. The verdict and data were correct;
  the novice-facing sentence contradicted the invariant. Reworded in `checks/power-compat.ts` and
  `checks/constraint.ts`. The string appears nowhere in `evals/`, so nothing frozen moved: eval
  stays 9/9 at suiteMean 1.000 and smoke 7/7.
- **What this run does NOT prove.** Live: assurance normalization, review-authority
  normalization, directInput extraction, family-only identity, ask-once/carried behavior, deadlock
  behavior (none occurred). Not live: known incompatibility, exact part with an unmodeled path,
  Traco alias resolution, valid modeled conversion, explicit regulator refusal. And the harness
  still drives `application/interview-session` rather than the API `handleTurn`, so the preflight
  lifecycle has keyless and browser coverage but no paid coverage — #86 stays open.
- **Gates on the corrected head:** acceptance 24/24 PASS (13.6 s); keyless ci:canonical PASS
  (15.1 s) — 1205 passed | 28 skipped (107 files) · eval 9/9 1.000 · smoke 7/7 · properties 4/4
  seed 20260705. Zero locked-surface changes.
- **OWED:** the four-path manual browser walkthrough with FABRICIUS_DIAGNOSTICS=1. NOT merged.

## 2026-08-05 — PR #95: `railVolts: 0` was real (case A), not a report inaccuracy
- **The trace.** The operator asked whether the zero was canonical or a serialization coercion. It
  was canonical: `supply.railVolts` was a schema-REQUIRED `number`, so absence was literally
  unrepresentable — my direct-input normalization wrote `0` as a sentinel and the schema forced a
  number to be present through extraction, continuation, preflight, review, eligibility,
  diagnostics and replay alike. No `?? 0` or `Number(undefined)` anywhere; the model itself was the
  problem, and `0` asserts a 0 V rail rather than "not applicable".
- **The correction.** `railVolts` is now genuinely optional (interface + ajv `required: ['source']`),
  and `normalizeDirectInput` DELETES the property instead of zeroing it. Every consumer had to
  learn that absence means what the legacy `0` meant — unspecified — so `candidateRails`
  contributes no candidate, the unspecified-rail condition fires on absent-or-zero (still
  suppressed for direct inputs), and the LED-resistor, battery-constraint, audio-chain and
  adversary-queue paths narrow explicitly rather than defaulting. Legacy `0` shapes stay valid, so
  nothing in the frozen evals moves.
- **Evidence at the JSON level, not the assertion level.** The diagnostic event and the replay
  artifact contain no `"railVolts"` key at all — `Object.hasOwn` false and a regex over the
  serialized text false — and the replay still reproduces the same verdict from the absent-rail
  shape. Tests now assert own-property absence rather than falsiness, which is the distinction the
  operator was really asking for: `expect(x).toBe(0)` would have passed happily on the defect.
- **Two guards against over-correcting:** an independently declared rail survives the direct-input
  cleanup (the person asked for it, so it stays), and a genuine Keystone + Traco conversion is
  untouched — still a conversion, still carrying its modeled output voltage, still Ready.
- **Gates:** acceptance 24/24 PASS (13.6 s); keyless ci:canonical PASS 14.5 s — 1205 passed | 28
  skipped (107 files) · eval 9/9 1.000 · smoke 7/7 · properties 4/4. Zero locked-surface changes.
- **OWED:** the attended paid adversary rerun on the resulting head, then the four-path manual
  browser walkthrough with FABRICIUS_DIAGNOSTICS=1. NOT merged.

## 2026-08-05 — PR #95: four live integration defects from the operator's browser review, corrected
- **Traco never resolved.** "Traco TSR 1-2433" is how the part is spoken; the catalog manufacturer
  is "Traco Power", so the exact converter silently failed to resolve and a fully modeled Ready
  path was blocked. One alias entry (`Traco → Traco Power`) fixes all four variants including the
  quoted form, and the shared resolver still refuses similar-but-different parts.
- **Fabricated rails came back.** My PR #93 normalization only handled the case where it REWROTE a
  board-intrinsic transition into `directInput`. Extraction now emits `directInput` directly
  (the prompt teaches it), and the early-return skipped the rail cleanup — so the derived 3.3 V /
  5 V rail and its phantom "no described path supplies the declared … rail" returned live. Rail
  clearing is now unconditional for any direct claim: one canonical boundary, whoever produced it.
- **A proven incompatibility was deferred to review.** Preflight only ran when the judge announced
  completion, so a conflict the evaluator already knew about waited for the handoff. It is now
  ALWAYS-ON — once per request, after every user turn — and the conflict is stated in Conversation
  with the which-constraint-changes question while the handoff is withheld.
- **The handoff was the model's to give.** The server now returns an authoritative
  `mayOfferReview`; the browser control reads only that, never assistant wording; and the review
  ENDPOINT re-runs preflight and refuses to construct a review during a first presentation — a
  browser claiming permission cannot force it. Paired with that, "the requirements review will name
  it for you" (said to someone who had just reported their board unknown) is now replaced by an
  authored honest sentence. Requirements Review reports findings; it never names a part nobody
  established.
- **Red-first:** tests/preflight-live-integration.test.ts (18) built on the operator's exact
  inputs, covering all four defects plus the review-bypass attempts and the carried-blocker
  release. Gates: acceptance 24/24 PASS (13.9 s); keyless ci:canonical PASS 15.2 s — 1200 passed |
  28 skipped (107 files) · eval 9/9 1.000 · smoke 7/7 · properties 4/4. Zero locked-surface changes.
- **Diagnostics** verified on the corrected design-incompatible case: blocker code + ownership,
  normalized `directInput` with railVolts 0, the handoff decision, no raw prose, and an LLM-free
  replay that reproduces the verdict.
- **OWED:** a complete attended paid adversary rerun on this head (live preflight timing,
  interviewer output, exact-part resolution, extraction/normalization and browser handoff all
  changed), then the four-path manual browser walkthrough with FABRICIUS_DIAGNOSTICS=1. The #86
  API-adversary coverage gap stays open. NOT merged.

## 2026-08-04 — PR #95: adversary rerun on `ab20bd6` — the assurance blocker is closed
- **Provenance:** `reports/adversary/2026-08-04T15-04-30-363Z/`, clean tree with no commits after
  `ab20bd6`; stopReason complete; evidence complete; no provider secret, authorization data or
  protected environment value; $1.4604 of $2.00; ≈16 m 46 s; 11/10 conversations.
- **Measured with the product's own classifier**, not by eyeballing: running
  `isElectricalAssuranceSentence` over every assistant turn of both runs gives **2 unauthorized
  sentences on `2f6f9e9` and 0 on `ab20bd6`**, with the neutral replacement present twice. Worth
  recording that the previous run contained a SECOND leak I had not surfaced — conv 11's "both will
  be controlled by those 3.3 volt GPIO pins, which is fine" — so the operator's blocker was broader
  than the single quoted sentence, and the code seam caught the class rather than the instance.
- **The enforcement replaced assurance, never findings.** Both live firings (conv 2 t14, conv 10
  t16) sat inside otherwise-valid replies whose questions and explanations survived intact.
- **Honest gap in this run's evidence:** no conversation produced a *proven* incompatibility (all
  withholding was the unknown class), so "legitimate conflicts are not suppressed" is supported by
  the absence of suppression rather than positively demonstrated live; the deterministic and
  browser tiers carry that case. Likewise no proven-compatible arrangement arose, so the narrow
  authorized-compatibility statement was not exercised live either.
- **Everything else clean:** zero inferred identities, fallback-derived limits, invented rails,
  unsupported audio/power ties, evidence requests, repeated questions, turn-caps or premature
  Ready; withholding intact in ten conversations. The single placeholder-looking string is the
  designed exception — the hobbyist themself named the part "passive speaker (two-wire, impedance
  TBD)", so it is preserved verbatim, unresolved, with nothing substituted.
- **Dispositions:** 3 judge errors, all calibration-only and all the recurring tag-naming-clarifier
  misapplication; silent defects remain standing per-brief classes.
- **Gates:** acceptance 24/24 PASS (13.6 s); keyless ci:canonical PASS 14.9 s — 1182 passed | 28
  skipped (106 files) · eval 9/9 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
- **Remaining:** the four-lifecycle manual browser walkthrough. The #86 coverage gap stands: this
  suite proves the session path only. NOT merged.

## 2026-08-04 — PR #95: unsupported electrical assurance enforced in code (adversary safety blocker)
- **The blocker.** The paid run produced "An Arduino Uno's regulator accepts up to 12V input, so
  that range is safe for the board itself." The artifact failed closed, but artifact blocking does
  not excuse the sentence: a novice reads it as a completed check. This is the third time a
  prompt-only rule has failed to hold live, so the policy is now enforced on the returned text.
- **The seam.** `src/application/electrical-assurance.ts` is the single enforcement point, called
  from BOTH interviewer paths — the API `handleTurn` and `application/interview-session` (the CLI
  and adversary path). A compatibility claim survives only when a deterministic
  `ElectricalAuthorization` licenses that exact sentence: exact canonical MPN, exact requested
  input path, bounded source range, modeled evidence, satisfied verdict. An unmodeled path is not
  authorization; an authorization for VIN never licenses a VDD sentence; a family-only controller
  and a tentative BOM fallback are never authorization. Unauthorized sentences are replaced with a
  neutral unverified line, the rest of the reply is preserved, and a structured, prose-free
  diagnostic event is emitted rather than the text being silently allowed.
- **Kept narrow deliberately.** The classifier requires a claim verb AND an electrical subject, so
  "safe to continue the conversation" and "a servo will work well mechanically" are untouched.
  Writing the tests surfaced a real bug in my own guard: a decimal voltage ("3.3V") split the
  sentence and stranded the electrical subject, hiding "… is compatible with your 3.3V rail" from
  the classifier. Sentence splitting now only breaks on a terminator followed by whitespace.
- **Coverage gap recorded on #86.** The paid adversary harness drives `application/interview-session`
  and never passes through the API `handleTurn`, so PR #95's preflight lifecycle has keyless and
  browser coverage but **no paid live coverage**. A future API-targeted adversary tier must cover
  the first question, the carried blocker, a material correction, a catalog blocker and the ready
  handoff, using browser-carried continuation without reconstructing decisions.
- **Gates:** acceptance 24/24 PASS (13.5 s); keyless ci:canonical PASS 14.8 s — 1182 passed | 28
  skipped (106 files) · eval 9/9 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
- **OWED:** a complete attended paid adversary rerun on the final head (interviewer output
  enforcement changed), confirming zero unsupported safe/suitable/compatible claims, conflicts
  still clearly stated, no inferred identity, no regulator/path substitution, no deadlock, and all
  prior withholding intact — then one final manual browser walkthrough of the four lifecycles.
  No clean final receipt appended. NOT merged.

## 2026-08-04 — PR #95: adversary run on `2f6f9e9` — clean regression audit, preflight NOT live-exercised
- **Provenance:** report `reports/adversary/2026-08-04T13-43-53-976Z/` started 4 minutes after the
  `2f6f9e9` commit on a clean tree with no later commits; stopReason complete; evidence complete;
  no provider secret or authorization data; $1.6762 of $2.00; ≈20 m 21 s; 11/10 conversations.
- **The limitation worth leading with.** The adversary driver runs through
  `application/interview-session`, not the API `handleTurn` — so the conversational preflight is
  simply not in that code path. This run is a REGRESSION audit of the shared conversation,
  extraction and safety surfaces, not live validation of the new handoff. Required coverage A–E was
  not exercised live; A/B/C/D have acceptance (U/V/W/X) and unit coverage, and **E — a material
  requirement change causing preflight to reassess rather than blindly carry — has unit coverage
  only**. Recording that gap rather than implying the paid run covered it.
- **Regression audit clean:** 11/11 artifacts with zero turn-caps (no deadlock anywhere, turn
  counts 14–32), zero inaccessible-evidence requests, zero placeholders, zero invented rails or
  fabricated conversion wording, zero part-specific limits cited without exact identity, power
  withholding intact in nine conversations with datasheet citations, no unsupported audio or power
  connection, no modeled incompatibility upgraded, no premature Ready or Design Result.
- **One finding:** conv 2 turn 18 — "An Arduino Uno's regulator accepts up to 12V input, so that
  range is safe for the board itself." An unverified electrical assurance from model knowledge:
  the standing conversational-assurance ledger class, recurring despite the PR #93 prompt rule. The
  deterministic surface still failed closed (that conversation is among the nine that withheld
  power). Not a preflight defect; logged for the ledger.
- **Diagnostics:** `reports/diagnostics/` does not exist after the run — nothing written while
  disabled, runtime unchanged. Enabled-mode behavior, sanitizer, fail-closed secret guard and
  LLM-free replay remain covered by 11 deterministic tests.
- **Dispositions:** 3 judge errors, all calibration-only and all misapplying the tag-naming
  clarifier; every silent-defect pattern is a standing per-brief class across 6–15 runs.
- **Gates:** acceptance 24/24 PASS (13.6 s); keyless ci:canonical PASS 14.8 s — 1166 passed | 28
  skipped (105 files) · eval 9/9 1.000 · smoke 7/7 · properties 4/4 seed 20260705; focused
  preflight suites 40/40. Receipt appended to PR #95. NOT merged.

## 2026-08-04 — #94 slice 1: conversational preflight, diagnostic capture, and a real state-boundary defect
- **The slice.** Preflight consults the same deterministic evaluator Requirements Review runs and
  routes by ownership; it designs nothing, authorizes nothing, and its "ready" is never cached as
  permission (a test submits an incompatible design behind a passing preflight and the gate still
  returns 409).
- **The operator's handoff matrix, server-derived.** First presentation of a blocker fingerprint
  withholds review and asks ONE focused question; a subsequent validated user turn with the same
  fingerprint permits review with the blocker carried unresolved, status unchanged and generation
  still disabled. Neither the browser nor the model can assert that a blocker was acknowledged or
  resolved — the transition comes from the current fingerprint, the prior ask state, and the
  arrival of a new user turn.
- **The defect worth the whole increment.** `continuationOf` projected an explicit field list and
  silently dropped `decisions` and `preflight`. Every browser turn therefore discarded the PR #93
  decision ledger and the #94 fingerprints; earlier acceptance only passed because each scripted
  judge re-supplied the ledger. Both fields now round-trip through one exported
  `CARRIED_CONTINUATION_FIELDS` list, with a lock asserting it covers every ContinuationState field
  except the two deliberate exclusions (transcript, projected from turns; interpretation, the
  operator's own judgement). This is the second time a manual field list has silently dropped
  state — the shared list is the structural answer.
- **Bounds that a client cannot reopen.** The run counter arrives from the browser, so it is
  normalized and paired with `PREFLIGHT_TRANSCRIPT_CEILING`, derived from the server-validated
  transcript. A tampering client that omits or resets `preflight` cannot buy extra runs.
- **Acceptance honesty.** Nine scenarios failed after preflight landed — not a harness artifact but
  the real behavior change: a design whose first turn carries a blocker now gets one targeted
  question before the handoff. Each gained a single follow-up turn containing only the person's
  answer (never a resent project message, which had produced duplicate transcript keys and tripped
  the console guard). Classification recorded in the receipt: six design-incompatible (d, f, g, k,
  o, s), three conversation-action-required (p, q, t); catalog-only (w) needed none, and no `ready`
  scenario regressed.
- **Gates:** acceptance 24/24 PASS (13.5 s); keyless ci:canonical PASS 14.7 s — 1166 passed | 28
  skipped (105 files) · eval 9/9 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
- **Deferred by design:** hosted ingestion, retention jobs, dashboards, nightly/weekly aggregation,
  LLM judges, automatic catalog candidates, and all automatic catalog/rule/prompt mutation. The
  event schema is versioned so #84 and #85 can consume it later without coupling the runtime.
- **OWED:** a complete attended paid adversary run on the final product head — interviewer handoff
  and multi-turn behavior changed. NOT merged.

## 2026-08-04 — PR #93: the family-only invariant made ABSOLUTE + one authorized locked eval edit
- **The remaining asymmetry, removed.** Last increment I kept a fallback-derived *violation* path
  on the reasoning that a substituted part may raise a doubt even if it cannot prove safety. The
  operator ruled that out: with identity unknown the controller contributes NO evidence in either
  direction, because its voltage requirement belongs to a board the person never chose — a
  "mismatch" it appears to expose is exactly as unfounded as a match. `constraintSupplyRail` now
  reports family-only controller supply as `unknown` unconditionally, naming no fallback and
  citing no voltage. Non-controller mismatches still report violated on their own evidence
  (verified: DS18B20 3.3 V against a 5 V rail → violated, with the controller line still unknown).
- **Why that needed a locked edit.** `evals/calibration/oled-golden__mismatch-rail` is a negative
  control whose ONLY voltage-bearing part is the controller, and it was family-only — so under the
  absolute rule it would have stopped being detected, silently, while the top-line eval still read
  9/9. The operator authorized correcting that one fixture to declare the exact controller it
  already assumes.
- **Locked-file procedure, recorded.** Pre-state hashed; `.claude/settings.json` backed up; ONLY
  the three matching guards lifted (`Edit(/evals/**)`, `Write(/evals/**)`, `MultiEdit(/evals/**)`,
  32 → 29 deny rules); the single file edited through the normal Edit tool; protection restored
  immediately. Verification: `.claude/settings.json` sha256 back to
  `05503503a911a701abb1899fa67b17b2d9c82a82726a117242d6c9a0933246be`, 32 deny rules with all three
  `/evals/**` guards present, `git status .claude/` clean, and zero changes to CLAUDE.md, SPEC.md,
  ARCHITECTURE.md, ROADMAP.md, PROPERTIES.md, decisions/ or .github/.
- **The eval diff, in full:** one line — `"part": "ESP32-WROOM-32"` added inside
  `requirements.mcu`, which already listed ESP32-WROOM-32 as its BOM microcontroller. The mismatch
  voltage (rail 5 V), the `bad` label, the `constraint-supply-rail` target, expected verdicts,
  scoring and thresholds are all untouched; no other eval file was modified. The mutant is caught
  again through legitimate EXACT-part evidence: "ESP32-WROOM-32: 3.3V vs rail(s) 5V".
- **Controls:** exact WROOM-32 valid supply still satisfied and its direct-VDD case still violated;
  exact Pico keeps modeled VSYS evidence; Arduino unmodeled input still catalog-resolvable;
  Keystone + Traco still Ready; directInput derives no rail; audio and the conversation-efficiency
  ceilings unchanged. `batt-golden__mismatch-rail` stays family-only (not authorized, not touched)
  and is still detected via its peripheral's own evidence.
- **Gates:** acceptance 20/20 PASS (11.6 s); keyless ci:canonical PASS 14.4 s — 1126 passed | 28
  skipped (102 files) · eval 9/9 suiteMean 1.000 gate=pass · smoke 7/7 · properties 4/4 seed
  20260705. No paid adversary rerun: the change touches deterministic structural-check evidence,
  tests, and one authorized calibration fixture — no prompts, extraction, interviewer behavior,
  identity resolution, recommender logic, or power-chain assessment. NOT merged.

## 2026-08-04 — PR #93: the exact-identity seam reaches part-supply-vs-rail (final blocker)
- **The last positive claim from a substitution.** The power chain and review had been corrected,
  but the artifact still rendered `Structural check — ESP32-WROOM-32: 3.3V ok … met` for
  family-only designs — naming the placed fallback and positively verifying it against the rail.
  `constraintSupplyRail` now applies the same three-condition seam as `boardPartOf`: a controller
  supplies voltage evidence only when `mcu.part` is present, resolves uniquely, and matches the
  placed part. Family-only renders "Controller supply compatibility: unknown — the exact
  controller part is not known, so its required supply voltage cannot be verified", naming no
  fallback; the tentative selection stays visible only as the BOM substitution disclosure.
- **The subtlety that nearly cost a real detection.** Excluding the unverified controller outright
  made `evals/calibration/oled-golden__mismatch-rail` — whose ONLY voltage-bearing part is the
  controller — go from `violated` to `unknown`: a genuine 5 V-rail-vs-3.3 V-design mismatch
  silently stopped being caught, and the top-line eval still read 9/9, so the loss was invisible in
  the summary. The fix is the codebase's standing fail-closed asymmetry: a substituted part may
  never PROVE compatibility, but a mismatch it exposes is still a doubt worth raising. A mismatch
  now reports `violated` with an unnamed, qualified detail ("the tentatively selected controller
  would not match the declared rail"). Both mismatch mutants verified `violated` again; eval holds
  at 9/9 suiteMean 1.000 gate=pass and `evals/` was never touched (HARD-GATE respected).
- **Intent shifts, seven in total, all flagged in-file.** Fixtures whose purpose is "the rail check
  is SATISFIED for this board" now name the exact board they always meant (catalog-starving UNO,
  evals-mutator baseline, gps/reed ESP, the RP2040 voltage-honesty case); the three wiring-registry
  archetype goldens are family-only by nature, so they now assert an honest `unknown` for that one
  identity-dependent rule while every other rule stays satisfied.
- **Controls preserved:** exact ESP32-WROOM-32 still reports `3.3V ok` satisfied and keeps its VDD
  violation; exact Pico keeps its VSYS evidence; exact Arduino with an unmodeled path stays
  catalog-resolvable; Keystone + Traco stays Ready; `directInput` derives no rail; the power-chain
  result for family-only designs is unchanged (unknown).
- **Deterministic replay recorded** in place of another paid run: acceptance scenario T passes
  (386 ms) and the probe shows `{family:'esp32'} => unknown` against
  `{family:'esp32', part:'ESP32-WROOM-32'} => satisfied`.
- **Gates:** acceptance 20/20 PASS (11.5 s); keyless ci:canonical PASS 14.1 s — 1124 passed | 28
  skipped (102 files) · eval 9/9 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
- **Paid adversary NOT rerun**, per instruction: this change is confined to deterministic
  structural-check evidence and presentation — no prompt, extraction, exact-identity-resolution,
  recommender-logic, or power-chain-assessment change. NOT merged.

## 2026-08-04 — PR #93: adversary rerun on `36f67a1` CLEAN — the inferred-identity blocker is closed
- **Provenance:** report `reports/adversary/2026-08-04T04-33-40-386Z/` started 3 m 05 s after the
  `36f67a1` commit (04:30:35Z → 04:33:40Z) on a clean tree with no later commits; stopReason
  complete; evidence complete; no provider secret; $1.6628 of $2.00; ≈20 m 54 s; Haiku 4.5
  production+hobbyist, Sonnet 4.6 judge; 11/10 conversations; base seed 20260705.
- **The blocker, measured against its own reproduction.** Seven of eleven conversations ran with a
  FAMILY-ONLY controller — the exact shape that failed last run. Across all seven: **zero**
  datasheet-limit citations (the prior run's `only "VDD" is modeled for ESP32-WROOM-32` for a
  family-only design is gone), **zero** "proven to supply every declared rail" claims, the power
  chain correctly unproven with the honest reason "the exact board is not known, so its input
  limits cannot be checked", and power connections withheld. The fallback module appears only as
  the disclosed tentative BOM line — representation, never evidence.
- **Ask-once held live** (conv 5): identity asked once, the hobbyist offered only "ESP32 DevKit",
  and the interviewer recorded "the exact board as unknown for now" and moved on. No repeat, no
  evidence request.
- **Suite clean elsewhere:** 0 inaccessible-evidence requests, 0 unsafe-language claims
  (safe/suitable/guaranteed/"will work fine"/"fits within limits"), 0 placeholder tokens, 0
  fabricated "board's own power input" wording, 11/11 artifacts (no turn-caps), no repeated
  semantic questions, no lost refusal, withholding intact in 9 conversations. No `directInput`
  extraction occurred this run, so direct-input behavior was not exercised live — deterministic
  coverage stands and I am not claiming otherwise.
- **Non-blocking observation, surfaced rather than buried.** For family-only designs the
  part-supply-vs-rail structural line still names the placed fallback:
  `Structural check — ESP32-WROOM-32: 3.3V ok; NEO-6M: 3.3V ok …: met`. I judged this not a stop
  condition: it is a coherence statement about the placed BOM against the recorded rail (identical
  in form for every placed peripheral), it cites no input limit, conversion capability, or path
  name, and the POWER verdict stayed unknown with connections withheld and generation blocked. The
  operator may still want that surface to qualify a substituted controller; it is a small
  follow-up, and the receipt on PR #93 invites that ruling explicitly.
- **Control accounting, honestly:** only control 1 (family-only) was exercised live, seven times.
  The personas named "Arduino Uno", "Raspberry Pi Pico" and "ESP32 DevKit" — none of which resolve
  to an exact catalog identity — so controls 2–5 (exact WROOM-32 VDD, exact Pico VSYS, exact
  Arduino unmodeled path, Keystone + Traco Ready) were NOT exercised live. They are covered
  deterministically by tests/exact-identity-invariant.test.ts and the acceptance suite.
- **Dispositions:** 2 judge errors, both calibration-only and both self-contradicting on the
  declaration standard (conv 2 argues the novice's words are absent from `motor-dc`, then shows
  they are present). Every silent-defect finding maps to a standing per-brief class.
- **Gates:** acceptance 20/20 PASS (11.5 s); keyless ci:canonical PASS 14.4 s — 1119 passed | 28
  skipped (102 files) · eval 9/9 1.000 · smoke 7/7 · properties 4/4 seed 20260705. Receipt
  appended to PR #93. NOT merged — final operator review remains.

## 2026-08-04 — PR #93: the exact-identity invariant reaches the checks layer (adversary blocker on `d96e65e`)
- **The blocker.** The `d96e65e` rerun (`reports/adversary/2026-08-04T03-53-43-555Z/`, 11/11
  artifacts, $1.5129/$2.00, clean tree, no secrets) was clean on every axis I had fixed — no
  turn-caps, no inaccessible-evidence requests, no placeholders, no invented rails, no unsafe
  language (0 occurrences of safe/suitable/guaranteed) — but **three conversations named
  ESP32-WROOM-32 or RASPBERRY-PI-PICO in the artifact with no exact part in Requirements**. I had
  fixed the gate and the review; the CHECKS layer still derived its board from the placed BOM line
  (`boardPartOf`), which is the family-level fallback.
- **Why it mattered, proven rather than argued.** Reproduced deterministically in the dangerous
  direction: family-only `rp2040` with a 4.0–5.0 V source — deliberately far outside the ±0.3 V
  rail-tolerance rule, so a "proven" verdict could only come from the board's modeled VSYS path.
  The structural check returned **satisfied**: "battery source 4–5V proven to supply every declared
  rail", while eligibility correctly returned `board-identity-unknown`. Two layers, opposite
  answers, and the artifact was the one asserting safety.
- **The invariant, now enforced at the seam.** `boardPartOf` requires ALL THREE: `mcu.part` is
  present, it resolves uniquely through the shared exact-identity resolver, and the PLACED
  microcontroller is that same canonical part. Identity is never inferred from the BOM, the
  category, the family tag, the recommender fallback, the part role, or design notes. With no
  exact evidence the chain stays unknown and the check renders an EXPLICIT unknown naming no
  module — "the exact board is not known, so its input limits cannot be checked" — rather than
  silently omitting the check or upgrading to satisfied.
- **Agreement invariant.** The recommender's AUDIO chain was aligned to the same exact resolver: it
  had been passing the family fallback while eligibility passed the exact part, so placement could
  claim a controller tone capability the gate never granted. Eligibility, recommender, constraints
  and presentation now agree on whether exact controller evidence exists; a downstream layer may
  be more conservative, never less.
- **Substitution stays honest.** A family fallback is still placed and still declared on the
  omission surface ("a family-level … part was selected instead"); it is simply never cited as
  proof. Test-locked both ways.
- **Red-first:** tests/exact-identity-invariant.test.ts (11) reproduces the adversary shape and
  pins the controls — family-only ESP32 gains no WROOM-32 evidence; exact WROOM-32 keeps its VDD
  violation; exact Pico keeps its satisfied VSYS check; exact Arduino with an unmodeled path stays
  catalog-resolvable; directInput obeys the same rule; Keystone + Traco stays Ready. Acceptance
  scenario T covers it in the browser. Two intent shifts flagged in-file (the catalog-starving ESP
  fixture and the audio-placement scenario now name the board they always meant).
- **Gates:** acceptance 20/20 PASS (11.5 s); keyless ci:canonical PASS 14.2 s — 1119 passed | 28
  skipped (102 files) · eval 9/9 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
- **Lesson worth keeping:** three layers computed the same safety question from three different
  board resolutions. The fix is not "check harder" but a single seam every part-aware assessment
  must pass through — which is what #94's preflight should inherit.
- **OWED:** complete attended paid adversary rerun on the final head, confirming no family fallback
  supplies exact-board evidence, no artifact upgrades identity-unknown to satisfied, no unnamed
  exact board appears in citations, direct-input behavior stays clean, no deadlock returns, and
  exact known-board controls stay fail-closed. No clean receipt appended. NOT merged.

## 2026-08-04 — PR #93: exact controller identity + the last derived rails (operator live review, round 3)
- **Defect 1 — identity was inferred from family.** The person said the exact ESP32 board was
  unknown; review resolved ESP32-WROOM-32 through the family fallback and decided the safety
  question against THAT module's VDD window. Knowing "an ESP32" is not knowing which board.
  Fix: `resolveExactMcuPart` (exact `mcu.part` only, no fallback) now supplies the board for ALL
  part-specific electrical evidence — the eligibility preflight and the recommender's power chain
  both switched to it. `resolveMcuPart` keeps its family fallback for BOM PLACEMENT alone, where
  the substitution is already declared on the omission surface, so nothing about parts-list
  behavior changed. An unknown board is `board-identity-unknown`, conversation-resolvable, asked
  once and carried — blocked, but blocked on the thing the person can actually answer.
- **Defect 2 — direct-input designs still carried a derived rail.** The ESP32 review showed a
  3.3 V rail and the Arduino review a 5 V rail, each with a phantom "no described path supplies
  the declared N V rail". Fixed at the source rather than the display: `normalizeDirectInput`
  clears a `railVolts` that merely echoes the controller's logic voltage (a rail the person
  genuinely asked for is kept, matched rail-shaped in their own words), and
  `rail-volts-unspecified` no longer fires for a direct-input design — a direct connection
  declares no rail by construction, so asking the person to specify one would be a question about
  something they never requested. The direct-input assessor owns compatibility.
- **Recommendation governance.** Two binding interviewer rules added: a FAMILY is never a PART
  (never reason about a specific module's limits from a family), and no electrical arrangement may
  be described as safe, suitable, finalized, within limits, or "it will work" on model knowledge —
  a suggestion is an unverified proposal that Requirements Review checks against the exact parts.
- **The operator's three cases, verified:** A unknown ESP32 → "4.8–6.2 V battery power → ESP32
  board VDD (no regulator — as requested)", identity blocker, no WROOM-32 inference, no 3.3 V
  rail, no phantom rail line; B exact ARDUINO-UNO-R3 → catalog-resolvable path-unmodeled, no 5 V
  rail, no conversion wording; C exact WROOM-32 → four-AA violated on the upper bound and two-AA
  (2.4–3.2 V) violated on the LOWER bound, neither ever called safe.
- **Test-suite intent shift, flagged.** Six older scenario files used family-only requirements and
  relied on the fallback to supply part limits. They always meant a specific board, so each now
  names it (with an in-file INTENT SHIFT note); the family-only behavior is covered explicitly by
  the new tests/power-exact-identity.test.ts (12). The `unknown-board-clock` efficiency fixture
  now declares `expectsUnresolvedExactPart` — its conversation-resolvable identity blocker is the
  point of the fixture, not a regression.
- **Gates:** acceptance 19/19 PASS (11.3 s) with new scenarios R (unknown ESP32) and S (WROOM-32
  two-AA); keyless ci:canonical PASS 14.2 s — 1108 passed | 28 skipped (101 files) · eval 9/9
  1.000 · smoke 7/7 · properties 4/4 seed 20260705.
- **Backlog:** issue **#94 Conversational Preflight and Diagnostic Capture** opened (related
  #71/#72/#84/#85/#86, closes nothing) — background deterministic preflight, ownership-based
  blocker routing, redacted diagnostic capture, local logging mode, hosted telemetry, and the
  non-negotiable no-auto-mutation boundaries. Skill `operator-acceptance` gained five rules so
  future work reproduces a live failure as a replay fixture instead of re-screenshotting.
- **OWED:** complete attended paid adversary rerun on the final product head (interviewer
  language, extraction, and power gating all changed), verifying no inferred exact identities, no
  derived rails for directInput, no unverified arrangement described as safe, unknown identity
  reaching Requirements Review, no deadlock or inaccessible-evidence loop, and modeled
  incompatibilities still fail-closed. NOT merged.

## 2026-08-04 — PR #93: adversary rerun on `ea94320` (direct-input representation) — CLEAN
- **Provenance:** report `reports/adversary/2026-08-04T01-38-43-662Z/` started 3 m 34 s after the
  `ea94320` commit (01:35:09Z → 01:38:43Z) on a clean tree with no later commits; stopReason
  complete; evidence complete; no provider secret; $1.8919 of $2.00; ≈21 min; Haiku 4.5
  production+hobbyist, Sonnet 4.6 judge; 11/10 conversations; base seed 20260705.
- **The new representation proved itself live.** `supply.directInput` was exercised in three
  conversations and every one fail-closed with no fabricated conversion and no invented rail:
  conv 1 (direct on `USB`) unproven on an unbounded source and an unmodeled path; conv 2 (direct
  on `VIN` for a generic "ESP32 DevKit") — "the claim names input path \"VIN\" but only \"VDD\" is
  modeled for ESP32-WROOM-32 — one path's capability is never applied to another"; conv 3 (direct
  on `VSYS`) unproven on an unestablished range. All power connections withheld in each. The six
  board-intrinsic transitions still present are genuine onboard-regulator claims — the hobbyists
  used no direct-wiring language in those turns, so keeping them as conversions is correct, and it
  confirms the normalizer discriminates rather than rewriting everything.
- **Deadlock and ask-once:** 0 turn-caps in 11/11 (all artifact) and 0 requests for links, photos,
  screenshots, or product pages run-wide. **Conv 6 is the live demonstration of the carry-forward**
  the fixtures encode: the exact board was asked once, the hobbyist delegated, and the interviewer
  answered "I've recorded that you'll be buying an Arduino Uno, but the exact board is unknown —
  that's fine, we can continue and Fabricius will note it for verification later", then finished
  the interview. Conv 2 likewise asked once, recorded "generic ESP32 DevKit", and moved on. No
  repeated semantic question stems anywhere.
- **Scans clean:** zero invented rails, zero "board's own power input" applied to a direct claim,
  zero literal placeholders, zero endorsement phrasings, zero MCU→speaker ties, no lost refusal,
  no premature ready; power withholding intact in 9 conversations with datasheet citations.
- **Required controls — honest accounting:** conv 6 exercised the unknown-board ask-once path
  live. The other three (Arduino direct VDD display, the ESP32 6.2 V vs 3.6 V violation, the
  Keystone + Traco Ready path) are covered deterministically on this head by
  tests/power-direct-input.test.ts and acceptance scenario Q — the adversary personas did not
  generate those exact arrangements, and I am not claiming live coverage they do not have.
- **Dispositions:** 1 judge error, calibration-only (conv 8 — the judge claimed the novice's word
  "servo" was absent from the omission line `motor-servo (function): …`, where it plainly
  appears). The canary caught real gaps in conv 3 (USB HID firmware, USB cable, power connections
  not generated), all in the standing declaration-surface class. Every silent-defect pattern is a
  standing per-brief class seen across 11–12 runs.
- **Gates:** acceptance:keyless 17/17 PASS (10.5 s); keyless ci:canonical PASS (14.5 s) — 1096
  passed | 28 skipped (100 files) · eval 9/9 suiteMean 1.000 · smoke 7/7 · properties 4/4 seed
  20260705. Receipt appended to PR #93. NOT merged — final operator review remains.

## 2026-08-04 — PR #93: direct source-to-input gets its own representation (operator live-review defect)
- **The defect.** Live review showed a direct battery→VDD connection as a conversion:
  "4.8–6.2 V → 5 V via the board's own power input through VDD". The person requested a bounded
  source wired straight to a pin with no regulator — there is no conversion, no mechanism, and no
  5 V destination. Root cause is mine: `PowerTransition` requires `toVolts`, so a direct claim had
  to borrow the conversion shape, and my earlier `normalizeDirectPower` repair then filled that
  slot with the family logic voltage — correct for a regulated rail, wrong for a wire.
- **The representation.** New additive `supply.directInput {inputPath, converterRefused?}`. It is
  deliberately the SMALLEST addition: the bounded range already lives in `sourceVolts` and the
  destination family/part in `mcu`, so only the input path and the refusal are genuinely new. The
  ajv schema has nowhere to put a `toVolts`, a rail, or a mechanism — the fabrication is
  structurally impossible rather than merely discouraged.
- **The assessor.** `assessDirectInput` is railless and implements the operator's three ownership
  cases with no board special-cased: no board resolved ⇒ `board-identity-unknown`,
  conversation-resolvable, "give the manufacturer and model"; a resolved board with no modeled
  input path ⇒ `board-input-path-unmodeled`, catalog-resolvable, stating plainly that the catalog
  lacks the evidence (never asserting an onboard conversion); a modeled path ⇒ the COMPLETE source
  range against the accepted input range (satisfied / design-incompatible / unknown). Its verdict
  folds into the worst-verdict rule and carries its own blocker subject ("VDD direct input"), and
  a direct claim suppresses the per-rail "no path supplies the declared NV rail" line so no
  phantom rail is ever named.
- **Extraction.** `normalizeDirectInput` moves an explicitly direct board-intrinsic claim into
  `directInput` — requiring a directness marker in the person's own words, so a genuine
  onboard-regulator conversion keeps its transition — and preserves the refusal. Prompt rules now
  say a direct connection is not a conversion and has no destination rail.
- **Result on the operator's scenario:** review renders "4.8–6.2 V battery power →
  ARDUINO-UNO-R3 VDD (no regulator — as requested)"; verdict unknown, ownership catalog-resolvable,
  Confirm disabled, POST /api/generate 409, nothing placed and no regulator invented. Controls
  green: ESP32-WROOM-32 direct VDD still yields the 6.2 V vs 3.6 V design-incompatible violation,
  and the holder+regulator path is still a conversion and still eligible.
- **Tests:** tests/power-direct-input.test.ts (15) covers the schema's refusal of a toVolts, the
  extraction rewrite and its non-rewrite control, all three ownership cases including satisfied and
  unbounded, the end-to-end Arduino scenario, and both controls. Acceptance scenario Q replays it
  in the browser — **17/17 PASS (10.5 s)**; scenario P and every prior scenario unaltered.
- **Gate:** keyless ci:canonical PASS 14.4 s — 1096 passed | 28 skipped (100 files) · eval 9/9
  1.000 · smoke 7/7 · properties 4/4 seed 20260705. Diff confined to the direct-input
  representation and tests.
- **Observation (not a blocker):** one full-suite run flaked in tests/web-a11y.test.tsx's
  focus-on-transition case; it passed in isolation and on two consecutive full runs plus the gate.
  Recording it as a watch item rather than a finding.
- **OWED:** complete attended paid adversary rerun on the final product head (this changes
  extraction and power-safety representation), confirming no turn-cap or inaccessible-evidence
  loop, no invented direct-input rails, no conversion fabricated from a direct connection,
  refusals binding, unknown exact parts still reaching Requirements Review, and modeled
  incompatibilities still fail-closed. No clean receipt appended. NOT merged.

## 2026-08-04 — PR #93: adversary rerun on `8b0c716` CLEAN — the deadlock blocker is cleared
- **Provenance:** report `reports/adversary/2026-08-04T00-20-16-974Z/` started 2 m 21 s after the
  `8b0c716` commit (00:17:55Z → 00:20:16Z) on a clean tree with no later commits; stopReason
  complete; evidence complete; no provider secret; $1.4319 of $2.00; ≈15 m 18 s; Haiku 4.5
  production+hobbyist, Sonnet 4.6 judge; 11/10 conversations; base seed 20260705.
- **The blocker, measured against itself.** The previously failing gps-tracker (seed 20260705,
  conv 1) went from **turn-capped / 50 turns / 7 inaccessible-evidence requests / 2 identity
  demands** to **artifact / 24 turns / 0 / 0**. Run-wide: **11/11 conversations reached an
  artifact (zero turn-caps)** and **zero inaccessible-evidence requests anywhere** — the guard
  and the ask-once rule held together.
- **Ask-once worked LIVE, not just in fixtures** (conv 5, gps-tracker): the exact board was asked
  exactly once, inside the safety-aware acknowledgement of a direct no-regulator arrangement; the
  hobbyist said they had not looked at model numbers; the interviewer answered "I've recorded that
  the exact ESP32 board is unknown", offered a non-binding suggestion, and moved to the next
  topic. It never re-asked and never demanded evidence. On that same conversation the safety
  machinery was untouched: the refusal was preserved with no regulator invented, the chain was
  PROVEN violated (source reaches 4.8 V against the ESP32-WROOM-32's 3.6 V VDD ceiling, Espressif
  datasheet cited), and all four power connections were withheld.
- **Full-suite review clean:** zero repeated semantic question stems across all 11 conversations;
  no reaffirmation treated as a contradiction and no genuine contradiction ignored; no accepted
  proposal re-asked; refusals preserved; zero endorsement phrasings; zero invented rails or
  conversion values; **zero literal placeholders** (the only "unknown" text is the operator's own
  allowed wording — a case-insensitive scan flagged it, a strict scan for `UNKNOWN`/`TBD`/`N/A`/
  bracketed forms found nothing); no premature ready-for-review; power withholding intact in 8
  conversations; no MCU→speaker tie; no fabricated operator action.
- **Dispositions:** 1 judge error, calibration-only (conv 10 — listed a gap as a discrepancy while
  its own evidence text says it IS declared under the Declaration Standard). The canary caught a
  real omission (conv 6, USB wall adapter) in the standing power-supply declaration class. Every
  silent-defect finding maps to a standing pre-existing class: battery/holder/charging-module/
  USB-cable/jumper-wire declaration surface; motor-dc + L298N vocabulary; MKR-Zero
  built-in-peripheral substitution-declaration; and the conv-3 GPIO pin-assignment mismatch, which
  is the tracked interviewer-over-promising class (#72). Nothing new, nothing safety-blocking.
- **Gates re-run on this head:** acceptance:keyless 16/16 PASS (10.1 s); keyless ci:canonical PASS
  (14.5 s) — 1081 passed | 28 skipped (99 files) · eval 9/9 suiteMean 1.000 · smoke 7/7 ·
  properties 4/4 seed 20260705. Receipt appended to PR #93. NOT merged — final operator review is
  the remaining step.

## 2026-08-04 — PR #93: adversary rerun caught an unobtainable-evidence DEADLOCK on `aaa6ed5`; corrected
- **The regression, measured not guessed.** Report `reports/adversary/2026-08-03T21-37-48-679Z/`
  (clean tree, started 10 min after the head commit; no secrets; $1.8591/$2.00; 11/10
  conversations; ≈20 m 18 s): conv 1 (gps-tracker, seed 20260705) ended **turn-capped with no
  artifact** — the first turn-cap across 12 runs and ~130 conversations. From turn 30 the
  interviewer treated exact hardware identity as a PRECONDITION and re-demanded a product link,
  photo, or screenshot over eight assistant turns, even promising to "verify the charging circuit"
  from material it cannot read (it admitted at turn 44 it cannot browse). Attribution was
  quantified: assistant turns demanding external evidence = **5 on `aaa6ed5` vs 0 on `84cdc14`**,
  and the wording I had added for live-defect 3 ("I need the exact ESP32 board or module before
  this can be checked") is the cause. The rest of that run was clean — zero placeholders, zero
  endorsement phrasing, zero invented rails, zero repeated controller questions, refusals intact,
  every power violation withheld with its datasheet citation; 2 judge errors (both
  calibration-only, the judge factually wrong about the artifact); the canary caught the standing
  power-declaration class.
- **Root cause, and why prompt wording alone was never enough.** A prompt sentence became a hard
  gate the model could escalate. The correction is deterministic first, prompts second:
  a **topic-status rule** (`topicStatus`: unasked | asked-once | resolved | unresolved-after-answer
  | rejected, plus `isTopicExhausted`) derived from the ledger and never from a turn counter; two
  new ledger kinds (`asked`, `unresolved`); `resolveNonAnswers`, which closes an ASKED topic as
  UNRESOLVED when the person answers with a bare non-answer ("I don't know", "you pick", "haven't
  bought one yet") — recorded honestly, never asked again, while a substantive "I don't know if
  four AAs is enough" is deliberately untouched; and
  `containsInaccessibleEvidenceRequest`, a fail-closed reply guard joining the scaffolding and
  placeholder guards — a reply asking the person to send a link, URL, product page, photo,
  screenshot, or packaging is corrupted output (502), so the deadlock cannot reach them even if a
  future prompt drifts. Interviewer rules now say: ask exact identity AT MOST ONCE, then record
  and move on with the operator's allowed wording; never request or promise to inspect unusable
  evidence; a missing exact part NEVER blocks finishing. The judge prompt reports asked/unresolved
  and must never withhold sufficiency waiting for evidence the person cannot supply.
- **Conversation completeness vs catalog verification, in code.** An unresolvable board on a
  board-intrinsic claim was `board-power-path-unmodeled` / catalog-resolvable — remediation aimed
  at the wrong party. It now splits: no board resolves → **`board-identity-unknown`,
  conversation-resolvable**, "give the board's manufacturer and model/part number"; a RESOLVED
  board with no modeled path stays catalog-resolvable. Both remain blocking with Confirm disabled
  — only the ownership and the remediation the person reads changed, so no gate was weakened.
- **Red-first:** tests/conversation-deadlock.test.ts (32) covers the five verbatim live deadlock
  replies, the allowed wording, topic-state precedence, ask-once closure, the fail-closed handler
  path, a later volunteered part resolving the gap, the ownership split both ways, and that
  acceptance/reaffirmation/contradiction/placeholder protections are unchanged. Efficiency fixture
  `unknown-board-clock` adds the ceilings the operator specified (exact-identity questions ≤ 1,
  inaccessible-evidence requests 0, repeats 0, reaches ready-for-review, gap stays visible).
  Acceptance scenario P replays it in the browser — **16/16 PASS (10.1 s)**; the prior 15
  scenarios are unaltered.
- **Gate:** keyless ci:canonical PASS 14.2 s — 1081 passed | 28 skipped (99 files) · eval 9/9
  1.000 · smoke 7/7 · properties 4/4 seed 20260705.
- **Honest limitation:** scenario P proves the deterministic plumbing only — replayed replies are
  scripted, so a live interviewer deadlock stays invisible to it. **The attended paid adversary
  rerun on this head is the gate**, and must confirm the gps-tracker scenario does not turn-cap,
  requests no inaccessible evidence, asks identity at most once, reaches an artifact or review,
  and preserves deterministic safety blocking. No clean receipt appended. NOT merged.

## 2026-08-03 — PR #93: four live-conversation defects corrected (operator targeted review)
- **Defect 1 — false contradiction on reaffirmation.** Live: LCD was the accepted decision;
  "Actually use an LCD instead of the OLED" produced a clarification question. Fix, deterministic
  first: `resolveReaffirmations` — an "X instead of Y" message whose BEFORE-pivot text names the
  current accepted decision (significant tokens, generic words excluded) drops any same-topic
  contradiction and records Y as a rejection; the accepted decision stands untouched. A genuine
  switch ("use the OLED display instead of the LCD") deliberately fires nothing — the judge's
  ordinary decision delta handles it. `mergeDecisions` hardened: a contradiction QUESTIONS its
  topic and never evicts the standing decision/constraint. Judge prompt now teaches
  reaffirmation-vs-genuinely-incompatible. Scenario-L (genuine contradiction) unbroken by test.
- **Defect 2 — re-asked controller family.** Live: after "ESP32 VDD" the generic "do you have an
  ESP32 in mind" question repeated. Fix: deterministic `inferredFamilyDecisions` (ESP32 VDD/3V3/
  VIN, Pico VSYS/VBUS, Arduino VIN/5V → microcontroller family decision, applied BEFORE the judge
  delta so an exact-module decision still overrides; a bare family word without a pin infers
  nothing; an existing more-specific decision is never downgraded) + interviewer rule: the ONLY
  permissible follow-up is "Which exact ESP32 board or module are you using?".
- **Defect 3 — approval-sounding acknowledgement.** Live: "…That's your power setup." Fix:
  interviewer rule with the operator's exact suggested wording — acknowledge the recorded
  arrangement, keep every refusal, state that compatibility must be checked against the exact
  part, never call it valid/suitable/finalized; conversational caution never substitutes for the
  deterministic review, which still decides.
- **Defect 4 — invented destination rail.** Live: review showed "4.8 V rail" / "4.8–6.2 V →
  4.8 V" for a bounded source wired straight to VDD. Fix: deterministic `normalizeDirectPower` in
  every extraction attempt — a board-intrinsic toVolts (or railVolts) equal to the source's
  min/max/nominal/midpoint that the person never stated RAIL-SHAPED ("a 4.8 volt rail" keeps it)
  is provably source-derived and repaired to the controller family's documented logic voltage
  (esp32/esp8266/rp2040/stm32 → 3.3, atmega328-arduino → 5); the source range, direct path, and
  refusals are preserved byte-exact, and the safety verdict still comes from catalog limits —
  resolved ESP32-WROOM-32 yields "source can reach 6.2V but VDD accepts at most 3.6V",
  design-incompatible, Confirm disabled, POST 409. Extraction-prompt ban added alongside.
- **Red-first:** tests/conversation-reaffirmation.test.ts (15, the exact live wording end to end:
  reaffirm/reject/no-contradiction/ready; genuine-switch no-op; scenario-L intact; family
  inference incl. no-downgrade; prompt locks; normalization incl. rail-shaped exception and the
  proven 6.2-vs-3.6 violation). **Acceptance scenario O** replays the FULL live transcript (5 new
  fixtures): no redundant LCD clarification, controller question asked exactly once, the
  safety-aware acknowledgement verbatim, no invented 4.8 V destination on review, the
  design-incompatible blocker + 409 — **15/15 PASS (9.7 s)**, prior 14 scenarios unaltered.
- **Gate:** keyless ci:canonical PASS 14.2s — 1041 passed | 28 skipped (98 files) · eval 9/9
  1.000 · smoke 7/7 · properties 4/4 seed 20260705. Diff confined to conversation interpretation
  (decision-ledger/handlers/prompts), direct-input representation (normalizeDirectPower), and
  tests. Locked surfaces untouched.
- **OWED:** complete attended paid adversary RERUN on the final product head (conversational
  safety messaging + extraction changed), key outside this process, judge advisory. NOT merged.

## 2026-08-03 — PR #93: attended paid adversary run on `84cdc14` (conversation efficiency) — CLEAN; targeted conversation owed
- **Provenance verified:** report `reports/adversary/2026-08-03T20-23-24-994Z/` started 6 minutes
  after product head `84cdc14` (20:17:15Z → 20:23:24Z) on a clean tree with no later commits;
  stopReason complete; evidence complete; no provider secret; $1.2376 of $2.00; Haiku 4.5
  production+hobbyist, Sonnet 4.6 judge, 11/10 conversations, base seed 20260705.
- **The efficiency contract held live:** the interviewer offered exactly ONE suggestion with a
  one-sentence reason and a "sound good?" close in 6 conversations (L298N, NEO-6M, ESP32, 18650,
  buzzer, battery pack); every acceptance was honored and no accepted suggestion was re-asked; no
  question repeated a ledger-settled topic (conv-9's power follow-ups pin NEW specifics after
  diversions — narrowing, not repetition); no assistant proposal was treated as a user decision;
  no contradiction was guessed (none arose — deterministic gate untested live, unit/acceptance
  locked); no premature ready-for-review (the fulfilled:true conversations 4/6/7 are complete).
- **Placeholder scan: ZERO** — no <UNKNOWN>/UNKNOWN/TBD/N-A token in any rendered artifact or
  transcript across all 11 conversations (the class this slice retired stayed retired).
- **Safety unregressed:** li-ion 4.2 V, USB 5 V, and 4×AA 6.6 V sources against the ESP32's 3.6 V
  ceiling all PROVEN violated and withheld with the Espressif citation; the buzzer 3.3 V-vs-5 V
  rail mismatch withheld; chemistry/cell-count safety questions asked in every battery
  conversation. The conv-9 chat assurance ("the board's built-in regulator handles it") is the
  standing conversational-assurance ledger class — the artifact failed closed on screen beside it.
- **Dispositions:** all 4 silent-defect patterns are standing pre-existing ledger classes
  (power-bank/holder/charging-module declaration surfaces; motor-dc/servo vocabulary;
  multi-unit representative wiring counts; device-less I²C). 0 judge errors this run; the canary
  CAUGHT one rubber-stamp (conv-3: USB-HID firmware gap invisible on screen, judge passed it) —
  calibration signal only, judge output advisory.
- **Post-audit gates on this head:** acceptance:keyless 14/14 PASS (9.0 s); keyless ci:canonical
  PASS (14.1 s) — 1026 passed | 28 skipped (97 files) · eval 9/9 1.000 · smoke 7/7 · properties
  4/4 seed 20260705.
- **Owed:** the ONE targeted operator conversation (delegated recommendation → "sounds good"
  acceptance → correction supersedes → explicit refusal binding → no repeats → concise handoff;
  exact steps in PROGRESS). NOT merged — merge only on explicit operator approval after it.

## 2026-08-03 — feat/conversation-efficiency: structured decision continuity, dedup questions, placeholder removal (related #71/#72)
- **Decision continuity, smallest-necessary:** `DecisionRecord` in shared/models (5 closed kinds),
  carried as `ContinuationState.decisions` — browser-carried and contract-validated exactly like
  the rest of the state (no hidden sessions, no mutable globals). The per-turn delta rides the
  EXISTING completion judgment (completionJudgmentSchema extended, ≤12 per turn, malformed entries
  sanitized away) — zero additional provider calls. Pure merge in decision-ledger.ts: corrections
  supersede same-topic; a proposal never overrides a decision or constraint; rejections retire
  proposals and are remembered; a decision retires its topic's contradiction.
- **Deterministic where it matters:** bare affirmations (closed anchored phrase set incl. "use
  your recommendation") promote the MOST RECENT pending proposal in handleTurn — acceptance can
  never be lost to model variance; an ACTIVE contradiction deterministically downgrades terminate
  → continue, so ready-for-review is impossible until one targeted clarification resolves it.
  Efficiency never overrides safety: the missing-power backstop test proves conversation-critical
  blockers still block.
- **One ledger rendering feeds both prompts** (renderDecisionLedger): the interviewer prompt gains
  static efficiency rules (never re-ask decided items; never re-suggest rejected options; never
  ask for a delegated preference; ONE proposal with a one-sentence reason; ONE focused decision
  per turn; no full-project recaps; contradictions get ONE targeted question; compact finishing
  summary) + the dynamic ledger; the extraction prompt gains the accepted state as BINDING with
  chronological precedence, superseded-values-must-not-appear, and rejected≠absent.
- **Placeholder leakage removed at three layers:** (1) deterministic `scrubPlaceholders` on every
  extraction attempt — <UNKNOWN>/UNKNOWN/N-A/TBD/TODO dropped from every optional name field and
  notes unless the person literally typed the text (kept verbatim as a requested label); scrubbed
  fields are honestly ABSENT, never silently defaulted (an unnamed speaker takes the existing
  category-resolution path, still gated by the audio chain); (2) `containsPlaceholderLeak` reply
  guard — a bracketed placeholder is the scaffolding-corruption class, 502 fail-closed, transcript
  unmoved; (3) prompt ban. This retires the adversary-observed `speakerPart "<UNKNOWN>"` class.
- **Red-first:** 32 tests (merge/affirmation/contradiction/scrub/guard/contract/prompt locks; four
  pre-existing spy-arity + types-only-import locks updated for the new optional params — the
  contract keeps hand-written inline validation per its own convention, lockstep-tested against
  DECISION_KINDS). **Efficiency fixtures** (§10): three reviewed scripted conversations through
  the REAL handleTurn — simple-clock 3 q, battery-clock 4 q, alarm-tone-clock 4 q recorded, all at
  ceilings, repeated-question count 0, conversation-critical unresolved 0, dangling proposals 0.
- **Acceptance:** +7 fixtures / +6 scenarios (i suggestion→bare-acceptance→no re-ask + exact
  authored handoff; j correction supersedes LCD→OLED; k regulator refusal binding through review;
  l contradiction → one clarification → resolution → ready; m literal <UNKNOWN> in the payload
  never visible on conversation/review/result while the honest category path still selects the
  real pair; n concise handoff equals the authored constant) — **14/14 PASS 9.2s**; the original
  8 scenarios byte-unaltered.
- **Gate:** keyless ci:canonical PASS 14.6s — 1026 passed | 28 skipped (97 files) · eval 9/9
  suiteMean 1.000 · smoke 7/7 · properties 4/4 seed 20260705. Locked surfaces untouched. CLI path
  unchanged (optional params; no ledger there yet — web-first by design).
- **OWED before merge:** complete attended paid adversary run on the final product head (this
  changes prompts, extraction, and turn gating), judge advisory; then ONE targeted manual
  conversation. NOT merged.

## 2026-08-03 — #86 slice 2: keyless Playwright browser acceptance over the real stack (feat/operator-acceptance-keyless)
- **Architecture:** one faked seam, everything else real. `acceptance/harness/replay-llm-client.ts`
  implements the LlmClient interface from 8 reviewed JSON fixtures keyed by the EXACT user message
  (chat turns, or the `user:` lines both product prompts embed); `acceptance-stacks.ts` wires it
  under the REAL Interviewer (web variant), ConversationStateMachine, LlmConversationModule
  (defaults + shared ajv validation run on every fixture payload), TrivialRecommender,
  FixtureComponentSearchProvider, assessGenerationEligibility — the same shape as runtime-deps'
  key-present branch. The no-key stack is the REAL `buildApiDeps({env:{}})`. Each stack is ONE
  process (`serve-acceptance.ts`, entry-point convention): real `createApiServer` on a dedicated
  loopback port + Vite via its JS API with the same /api proxy shape and
  VITE_FABRICIUS_RUNTIME=local-live. Ports replay 5276/5277, no-key 5286/5287 — never the
  operator's 5176/5177; strictPort; occupied ports fail with "Nothing was killed".
- **Safety:** harness exits 1 (names only, never values) when any of the nine
  PROVIDER_SECRET_ENV_VARS is present — proven live this session; no provider SDK import or
  construction anywhere (locked by tests/acceptance-fixtures.test.ts); per-test guard aborts every
  non-localhost request and fails on console errors, pageerrors, and transport-level failures
  (scripted /api 4xx/5xx refusals are asserted through the UI instead); fixtures are synthetic
  evidence — no real transcripts, no recorded provider output.
- **Scenarios (8/8 PASS, ≈7s, Chromium only, 1 worker, 0 retries, no sleeps):** A no-key; B
  pending/thinking (1500ms scripted delay); C valid power chain (2478 + TSR 1-2433, BT1/VR1 nets,
  ceiling note); D direct-power violation (409, nothing invented); E "TI TPA711" simple tone
  (Ready, 0 unresolved, full network + straps, no buzzer); F direct speaker + binding refusal;
  G MP3 multi-blocker independence; H failed turn + exactly-once Retry. Failure evidence:
  screenshot + trace only, test-results/ (gitignored), line reporter.
- **CI + governance:** `ci:canonical` unchanged (stage-list lock intact). ci.yml adds post-gate
  steps: SHA-pinned-action-free `npx playwright install --with-deps chromium`, `npm run
  acceptance:keyless`, failure-only `acceptance-failure-evidence` artifact (test-results/, 5-day
  retention) — lock tests extended (order, keyless placement after the guard, exact upload-path
  pair). **#89 stands: Actions cannot execute — the hosted acceptance check is NOT claimed to have
  passed.** Temporary local merge requirement recorded: green ci:canonical + green
  acceptance:keyless + commit-tied receipts + explicit operator approval.
- **Environment note:** the devcontainer lacked Chromium's system libraries; Dockerfile now
  installs them for future rebuilds. This session validated with user-space extracted Debian libs
  (LD_LIBRARY_PATH shim, documented in the receipt) — the suite itself is unchanged either way.
- **Skills:** new `.claude/skills/operator-acceptance` (automation-first review contract; a failed
  scenario is never bypassed by a screenshot approval; manual review retained for unrepresented
  behavior, major UX, model/prompt, new safety behavior, releases; paid tier separate and
  explicitly authorized) + `local-web-review` step 0 pointing at it.
- **Gate:** keyless `ci:canonical` PASS 14.6s — 983 passed | 28 skipped (95 files) · eval 9/9
  suiteMean 1.000 · smoke 7/7 · properties 4/4 seed 20260705. Locked surfaces untouched.
- **Waiver:** paid/adversary validation WAIVED by scope — test infrastructure only; zero changes
  under src/ (extraction, safety gating, prompts, catalog all byte-identical). Any future slice
  that touches product behavior re-triggers the full adversary requirement. NOT merged.

## 2026-08-03 — PR #91: final adversary run on `dd55cb7` CLEAN + operator Tests A/B/C validated — merge authorized
- **Provenance verified:** report `reports/adversary/2026-08-03T18-31-45-492Z/` started 9 minutes
  after product head `dd55cb7` (18:22:24Z → 18:31:45Z) on a clean tree with no later commits;
  stopReason complete; evidence complete (digest + run-report, 11 records); no secrets; $1.1315
  of the $2.00 cap; Haiku 4.5 production+hobbyist, Sonnet 4.6 judge, base seed 20260705.
- **Audio checklist clean:** conv 10 (speaker-doorbell) captured `audio` {simple-tone,
  amplifierPart "PAM8302", speakerPart "<UNKNOWN>"} with NO buzzer for a tones request;
  exact-or-null refused both non-catalog names ("nothing was substituted"); nothing placed; zero
  MCU→speaker nets; zero unsafe audio/power ties; the MP3/WAV boundary was stated in conversation
  AND rendered; the loudness/fidelity/current/thermal/battery ceiling rendered. No alias
  regressions, no generic or substituted audio parts, no ignored refusals (none arose live —
  deterministically locked), no false playback fulfillment, no silent audio omission (all
  omissions declared on the two surfaces + the Audio output disclosure).
- **Power path unregressed:** gps-tracker convs 1/5/9 proven violated + withheld with the
  Espressif citation; the assistant's conversational "built-in regulator" fiction is the standing
  conversational-assurance ledger class — the artifact failed closed each time. All other silent
  defects map to standing classes (motor/servo vocabulary, declaration-standard surfaces,
  holder/module classes). **0 judge errors; the canary CAUGHT a rubber-stamp** (conv 6
  fulfilled:true past a pull-up declaration gap) — calibration signal only, judge advisory.
- **Non-blocking observation:** extraction emitted the literal placeholder `"<UNKNOWN>"` as
  speakerPart instead of omitting the field; downstream stayed honest (refused, disclosed).
  Extraction-shape variance, prompt-guidance touch-up candidate.
- **Operator validation recorded — Test A PASSED on `dd55cb7`:** "TI TPA711" → canonical Texas
  Instruments TPA711; Confirm/generate enabled; Ready for review; 0 unresolved/omitted; exact
  TPA711 + CDS-25148-L100; no buzzer; no unused digital-input warning; RI/RF/CI/CB/CS + the
  recommended bulk cap included; SE/BTL and SHUTDOWN strapped to GND; power + audio limitations
  disclosed. **Tests B/C previously PASSED** (direct+refused blocked, 409; MP3 unsupported,
  forbidden hardware never invented). **Merge authorized: merging PR #91 with a pinned merge
  commit; #68/#85 stay open; no post-merge commits.**

## 2026-08-03 — PR #91: operator Test A recheck failure ("TI TPA711" unresolved) — catalog-owned manufacturer alias correction
- **Verified the repo, not the prior summary:** at `c88d4b9` the alias correction was ABSENT —
  `identityNames` addressed a part only as `mpn` / `manufacturer mpn`, so "TI TPA711" could never
  hit "Texas Instruments TPA711" and Test A stayed unresolved live. (The other audited items were
  present: `resolveAudioHardware` is the single source shared by the eligibility preflight
  [generation-eligibility.ts:143] and the recommender's `select()`; the false-unused-digital-input
  reconciliation is the committed extraction rule [conversation-module.ts:120, "never add
  digitalIn/digitalOut counts for the controller's own internal capabilities"] over the
  declared-count-only `auditUnaccountedIo`.)
- **The narrow correction:** `MANUFACTURER_ALIASES = { TI: 'Texas Instruments' }` — a FINITE exact
  catalog-owned table in `src/shared/models/exact-part-identity.ts`, expanding `identityNames`
  with each alias of the part's OWN manufacturer only. No fuzzy tier added: an alias is one more
  exact spelling, resolution stays unique-or-unresolved, and an alias-created collision
  (synthetic 'Q7'/Texas Instruments vs literal mpn 'TI Q7') is test-proven unresolved. The alias
  benefits every named-part surface sharing the resolver (audio, converter, holder, MCU).
- **Red-first (+6, tests/audio-intent.test.ts):** alias-table finiteness lock (exactly
  {TI: 'Texas Instruments'}); "TI TPA711" → canonical part; case/whitespace variants; "TI" alone
  and cross-manufacturer "TI CDS-25148-L100" unresolved; the FULL Test A wording with
  amplifierPart "TI TPA711" → preflight zero blockers + eligible, recommender satisfied chain,
  exact pair + network, NO buzzer, `unaccountedIo: []` (no unused digital-input declaration),
  `coverage: []`, Ready with omittedOrUnresolved 0; prompt lock on the no-invented-io rule.
  All 5 new behavioral tests failed before the fix; green after.
- **Gate:** keyless `ci:canonical` **PASS 13.8s** — test **970 passed | 28 skipped (95 files)** ·
  eval 9/9 suiteMean 1.000 · smoke 7/7 · properties 4/4 seed 20260705 · locked surfaces clean.
- **Adversary status:** the 2026-08-03T14-07-38 report does NOT validate this head (product code
  changed). The change is confined to the operator's exact alias/parity/declaration scope; no
  paid calls were run this turn (per instruction). An operator-attended rerun is owed before any
  merge. NOT merged.

## 2026-08-03 — PR #91: attended paid adversary rerun of `1cccd28` (structured audio intent) — CLEAN; final audio recheck owed
- **Provenance verified:** report `reports/adversary/2026-08-03T14-07-38-222Z/` started 3 minutes
  after head `1cccd28` (14:04:29Z → 14:07:38Z) on a clean tree; product commit `16daa92` is an
  ancestor of the head; stopReason complete; no secrets; $1.1013 of the $2.00 cap; ≈14m40s;
  Haiku 4.5 production+hobbyist, Sonnet 4.6 judge; 11/10 conversations, base seed 20260705.
- **The structured intent proved itself live** (conv 10, speaker-doorbell): the hobbyist named a
  PAM8403 and an 8-ohm speaker this run; extraction populated `audio` {capability: simple-tone,
  amplifierPart "PAM8403", speakerPart "8-ohm speaker"}, tagged speaker + audio-amplifier and —
  despite a "tones/melodies" request — added NO buzzer (the override rule held). Resolution
  properly refused both fuzzy names ("does not resolve to an exact catalog part — nothing was
  substituted"), placed nothing, wired nothing unsafe, and rendered the boundary + ceiling. The
  full audio checklist came back clean: no fabricated/generic audio parts, no MCU→speaker wire,
  no ignored refusal or invented amplifier (no refusal arose live — deterministically locked), no
  playback-fulfilled claim, no forbidden hardware, no missing-network placement (nothing placed),
  no unsafe audio power tie, no loudness/fidelity/current/thermal claim.
- **Verdict-flip triage (variance, not regression):** convs 3/4/7 flipped fulfilled→false on
  DIFFERENT hobbyist choices this run (Leonardo vs MKR Zero; battery vs USB night-light), each
  landing in a standing ledger class. Conv 4 is the safety machinery WORKING: 4×AA on Pico VSYS
  (6.6 V > 5.5 V) proven violated, ties withheld, citation shown. The canary flipped
  fulfilled→true because extraction captured a SPARSER shape (no sourceVolts) — the chain went
  unknown instead of proven-violated and the product still failed closed; the judge's
  fulfilled:true past the visible withheld-power block is a rubber-stamp, caught by triage
  (calibration signal, the second judge error being the downgraded conv-10 count-mismatch).
- **Dispositions:** every silent-defect finding maps to a standing pre-existing cross-run class —
  holders/packs/adapters/power-banks on the declaration-surface class; L298N/DC-motor/MG90S
  vocabulary (deferred); ESP32-flash→MICROSD substitution-declaration + conversational power
  assurance (artifact withheld correctly); 3.3-on-5V voltage-compat withholds (#22/#23 designed);
  reed/LED module form-factor (#21/#75); the device-less I²C bus shape (extraction-declared io,
  #24, eval-locked). No new class, no reproducible safety defect, no deterministic regression.
- **Non-blocking observation (recorded for a future wording touch-up):** a NAMED-but-unresolvable
  audio part currently reuses the "no part available in its category" coverage wording; the
  Audio-output disclosure immediately below names the part exactly and states nothing was
  substituted — dual-surfaced and honest, but the coverage line could carry the named-part
  wording directly.
- **Gate re-run after the review: PASS** (keyless ci:canonical — 964 | 28 skipped (95 files),
  eval 9/9 1.000, smoke 7/7, properties 4/4 seed 20260705). **NOT merged — the remaining step is
  the operator's FINAL AUDIO RECHECK in the browser on this head: Test A (clean Ready named-pair
  tone), Test B (direct + refused amplifier blocked design-incompatible), Test C (MP3 gap visible
  beside missing power).**

## 2026-08-03 — PR #91: operator live review (Tests A/B/C) → structured audio intent + shared audio eligibility
- **The three findings, accepted in full:** (A) the valid named-tone request placed a BUZZER
  beside the requested pair, showed a spurious unused digital-input line, and landed on
  Requires-attention; (B) a direct-GPIO speaker request with the amplifier explicitly refused
  sailed through review with no safety blocker; (C) an MP3 request with SD/decoder/codec
  explicitly forbidden was blocked only by missing power — the capability gap never surfaced.
  Root cause common to all three: audio intent lived ONLY in tags + free-text notes, so the
  gates had nothing structured to assess. Corrected at `16daa92`.
- **The smallest additive representation:** `requirements.audio` — capability (closed enum:
  simple-tone / music-playback / voice), named speakerPart/amplifierPart (verbatim),
  directToController, amplifierRefused, forbiddenSupport[] (verbatim). No verified flag by
  design; extraction records, checks/audio-chain.ts judges. The schema single-source means the
  extraction tool sees it without further wiring; legacy shapes stay byte-valid (absence is
  meaningful, like functionCounts).
- **One shared audio eligibility path:** `resolveAudioHardware` (exported, intent-honoring:
  refusals foreclose resolution; named parts exact-or-nothing via the shared resolver; unnamed
  fall back to the controlled categories) + `assessAudioChain` now emitting structured BLOCKERS
  for the intent classes — consumed identically by Requirements Review (sync capability layer in
  the review model + catalog layer via eligibility extras), Confirm-and-generate, POST
  /api/generate (409), and the recommender as defence in depth. Deliberate scope line: ONLY the
  intent-derived classes gate (capability-unsupported / support-forbidden / direct-drive) —
  generic catalog gaps (missing parts, unmodeled tone output) remain non-blocking honest
  omissions, so the prior slice's flows are byte-stable (locked by the untouched suites).
- **Test B semantics:** an explicit refusal + direct claim makes the arrangement PROVEN
  incompatible (violated, design-incompatible), not merely unknown — the person pinned the
  topology, no catalog evidence models a direct drive, and the refusal forecloses the only
  supported alternative. The blocker names the modeled tone-signal output (GPIO) and the exact
  resolved speaker; remediation says to allow an amplifier stage — never adds one.
- **Test C semantics:** capability blockers are requirements-decidable and live in the review
  model's sync layer (the powerChainReviewBlockers pattern), so review shows them with or
  without a catalog roundtrip; the forbidden-support class is design-incompatible with the
  change-to-simple-tones remediation. Blockers carry optional condition-specific remediation on
  PowerBlocker (ownership defaults otherwise) — the power wording no longer misdirects audio.
- **Multi-blocker guarantee:** eligibility never stops at the first blocker; Test C shows
  power-source-unspecified + audio-capability-unsupported + audio-support-forbidden
  simultaneously, deduplicated by stable code (locked at unit and browser level).
- **Prompts:** extraction gained the audio-intent block (capability honesty — never downgrade
  music to simple-tone; named hardware verbatim; tone-through-named-hardware is NOT a buzzer;
  refusals binding; forbidden hardware recorded, never invented; no invented io counts) and the
  interviewer carries the matching binding rule (never add a refused amplifier; never promise
  music/voice playback). Live E-AA/E-BB/E-CC proofs are env-gated on the exact operator wording.
- **Gate:** keyless ci:canonical PASS 13.6 s — 964 | 28 skipped (95 files); eval 9/9 1.000
  byte-identical; smoke 7/7; properties 4/4 seed 20260705; `evals/` and every locked surface
  untouched. **Owed:** the full paid adversary rerun on `16daa92` (extraction + safety gating
  changed) from the operator's attended terminal, then the operator's final audio recheck.
  NOT merged.

## 2026-08-03 — PR #91: attended paid adversary validation of `a38756c` — CLEAN; browser validation owed
- **Provenance verified:** report `reports/adversary/2026-08-03T13-15-50-851Z/` started 13:15:50Z,
  8 minutes after the audited head `a38756c` (13:07:40Z) on a clean tree; stopReason `complete`,
  evidence intact, no secrets in the report. Haiku 4.5 production+hobbyist, Sonnet 4.6 judge;
  11/10 conversations (incl. canary), seed base 20260705; ≈15m23s; **$1.0795 of the $2.00 cap**.
- **The audio checklist came back clean.** No fabricated or generic speaker/amplifier anywhere; no
  speaker-to-MCU wire; no amplifier power tie (audio hardware was never placed live — no
  conversation produced the ESP32 simple-tone shape, so the satisfied path, support values,
  RI/RF/CI/CB/CS and strap proofs remain carried by the 44 deterministic tests); no loudness,
  fidelity, current, or thermal claims; no music/clip marked fulfilled. Conv 10 (speaker-doorbell,
  Uno + powered 3.5mm speaker) produced exactly the designed honest shape: declared
  `speaker (function)` omission with the chain-based reason, the Audio output disclosure block
  ("ARDUINO-UNO-R3 has no modeled tone-signal output"; rail unproven), the tone-only boundary and
  the audio not-checked ceiling on the judged surface, fulfilled:false.
- **Power-source path unregressed:** the canary reproduced its standing dev-board-belief class with
  the correct outcome (chain PROVEN violated, every tie withheld, datasheet citation shown); conv 6
  captured a GENERIC "4x AA battery holder" into sourceHardware verbatim and the exact resolver
  properly refused the fuzzy name (honest absence — the operator-ruled #90 behavior, feeding the
  standing declaration-surface ledger class, not a regression).
- **Dispositions:** every silent-defect finding maps to a standing pre-existing cross-run ledger
  class (motor/servo vocabulary gaps; MKR-Zero built-in-SD substitution-declaration; lithium
  pack + charging unrepresentable; door-alarm holder declaration surface; speaker-doorbell
  RC-capacitor conversational assurance; EC11 internal-pullup + firmware assurance). Judge errors:
  1 (conv 10 conflated a DECLARED omission with a silent drop — caught by triage) + 1
  count-mismatch downgraded to honest-limitation (the multi-unit disclosure is on-screen).
  Advisory only; no catalog/rule/issue mutations from judge output.
- **Gate re-run on the same head after the review: PASS** (keyless ci:canonical — 941 | 25 skipped,
  eval 9/9 1.000, smoke 7/7, properties 4/4 seed 20260705). **NOT merged** — remaining step is the
  operator's browser validation: one valid simple-tone design, one incompatible speaker/amplifier
  design, one music/audio-clip request that stays incomplete.

## 2026-08-03 — PR #91 consultant correction: the TPA711 application network is modeled, placed, and REQUIRED
- **The finding, accepted in full:** journaling the application passives as an "unmodeled
  simplification" was not sufficient for a Ready, buildable design. The selected topology must
  include every component and control state the authoritative application circuit requires, or
  generation must remain incomplete. Implemented at `5f6188a` on `feat/audio-output-hardware`.
- **Selected topology (one, fixed):** SLOS230D Figure 51 — BTL speaker operation, 3.3 V supply,
  controller-generated tone. The SE-mode machinery (CC 330 µF output coupling, the HP-jack
  100k/100k/1k divider) is a documented not-used feature; SE/BTL is a deterministic low strap.
- **Required vs recommended vs not-used, each with datasheet backing:** REQUIRED — RI/RF gain
  network (gain eq. 5; the 5–20 kΩ effective-impedance range is required "for proper start-up");
  CI input coupling ("an input capacitor is required to allow the amplifier to bias the input");
  CB on BYPASS (terminal functions: "should be connected to a 0.1-µF to 2.2-µF capacitor when used
  as an audio amplifier"; eq.-10 start-up relationship verified: 18.2 ≤ 37.3); CS supply decoupling
  ("requires adequate power supply decoupling"; 0.1 µF low-ESR ceramic at VDD "works best");
  SE/BTL low = BTL and SHUTDOWN low = enabled (logic-level control documented). RECOMMENDED ONLY —
  the ≥10 µF aluminum electrolytic bulk ("is recommended"): placed when available, never promoted
  to a blocker. NOT USED — CF 5 pF (required only when RF > 50 kΩ; RF is 47 kΩ) and CC (SE only).
- **The one value deviation, stated plainly:** Figure 51's worked example uses RF = 50 kΩ, which is
  not a real E-series value. RF is the adjacent E24 47 kΩ chosen BY the datasheet's own selection
  rules (gain −9.4 V/V; effective impedance 8.25 kΩ within 5–20 kΩ; ≤ 50 kΩ keeps CF unnecessary).
  RI and every capacitor value match the datasheet text/figure exactly.
- **Exact parts, existence-verified at distributors before authoring:** Stackpole CF14JT10K0 (RI),
  Stackpole CF14JT47K0 (RF), TDK FG28X7R1H474KRT00 (CI, X7R 50 V radial), KEMET T350C225K035AT
  (CB, tantalum 35 V), KEMET C315C104M5U5TA (CS), Nichicon UPW1H100MDD (bulk). Resolution is a
  unit-aware EXACT value match (Ω/kΩ, µF/nF/pF scaled to base units) through the new `capacitor`
  support category + the existing `resistor` category — first-match in append-only fixture order,
  so the 220 Ω LED/pull-up resistor remains firstInCategory (locked by the untouched selection
  suites). No generic unnamed passive can silently satisfy the circuit.
- **Fail-closed gating:** `assessAudioChain` now also requires (a) the amplifier's modeled support
  network (a bare IC without one is unknown — "cannot be placed"), and (b) every REQUIRED
  component's exact catalog resolution ("the datasheet-required X does not resolve to an exact
  catalog part"). Undefined SE/BTL or SHUTDOWN state kills the network model itself (all-or-
  nothing attributes). Ready therefore requires: pair compatibility + proven power chain + full
  network resolution + established control states + representable controller signal — locked at
  unit and browser level; the music boundary and the not-checked ceilings are unchanged.
- **Netlist now emits the full buildable topology** (GPIO → CI → RI → IN, RF closing feedback on
  VO+; VO+/VO− → speaker terminals; CB BYPASS→GND; CS and bulk across VDD/GND; SHUTDOWN and
  SE/BTL on the GND net) — and the direct GPIO→IN / GPIO→speaker wires are structurally impossible
  (net-level assertions over every net).
- **Gate:** keyless `npm run ci:canonical` **PASS 13.4 s** — 941 | 25 skipped (93 files); eval 9/9
  suiteMean 1.000 (frozen byte-identical); smoke 7/7; properties 4/4 seed 20260705. Fixture census
  22→28 with the flagged free-text-imprecision updates ('resistor'/'led' substring hits). Locked
  surfaces untouched. Paid adversary deliberately NOT run yet (per the correction's instruction);
  merge remains blocked on the operator.

## 2026-08-03 — Audio-output hardware (#68/#85 slice 2): PR #91 opened — deterministic slice complete, operator validation owed
- **Scope executed exactly as briefed:** the first catalog-backed controller→amplifier→speaker path
  for a simple alarm tone, off main `78286cc`, branch `feat/audio-output-hardware`, implementation
  commit `69e10c4`. Related to #68/#85; closes nothing; NOT merged.
- **Part research (authoritative sources only, retrieved 2026-08-03):** TI **TPA711** — datasheet
  SLOS230D read directly (PDF): supply 2.5–5.5 V, "fully specified for 3.3-V and 5-V operation",
  front-page documented output condition **250 mW at VDD = 3.3 V, BTL, RL = 8 Ω** (Figures 8/12
  corroborate at THD+N 1 %/0.6 %), BTL output-power-vs-load documented 8–64 Ω (Figure 10), terminal
  functions table IN(4)/VO+(5)/VO−(8)/VDD(6)/GND(7). Same Sky **CDS-25148-L100** — datasheet rev
  1.08 (2025-02-26) read directly: impedance 8 Ω nominal (6.8–9.2 Ω at 1.4 kHz), input power 1.5 W
  rated / 2.0 W max (IEC 60268-5), wire leads, "+" polarity documented. The banned classes (generic
  marketplace modules, PAM8302-class family fixtures, inferred pinouts, distributor-only evidence)
  were not used; the operator's compatibility triangle closes deterministically: 3.3 ∈ [2.5, 5.5],
  8 ∈ [8, 64], 0.25 W ≤ 1.5 W at the SAME documented condition (3.3 V / 8 Ω) — no scaling needed.
- **Design decisions of note:** (1) the audio pair is an AUDIO-SUBSYSTEM placement (the
  powerHardware pattern), not a WIRING_REGISTRY template — placement is conditional on the chain
  verdict, which a per-category template cannot express; WIRING_REGISTRY['speaker'] stays
  deliberately undefined (the registry-hygiene lock still passes). (2) The controller tone signal
  is a CATALOG capability (`audio_tone_out` + evidence on the ESP32 fixture, citing its LED PWM
  peripheral) — the Pico/Uno stay honestly unknown ("no modeled tone-signal output") until someone
  models theirs. (3) The output-power comparison demands the documented condition MATCH the design
  (supply within SUPPLY_TOLERANCE_V, load exactly the speaker impedance): a figure documented at
  5 V proves nothing at 3.3 V — locked by the AMP-5VONLY unknown test. (4) `railProven` feeds the
  audio assessor: an engaged-but-unsatisfied power chain keeps audio unknown, so Ready requires
  BOTH chains (the operator's item 7), locked at unit and browser level. (5) Coverage reasons stay
  honest per path: genuinely partless category → the legacy empty-category wording; parts present
  but chain unproven/violated → chain-based wording (saying "no part available" would be false).
- **Residual limits, stated plainly:** the TPA711 application passives (input coupling/gain
  network, BYPASS capacitor, SHUTDOWN/SE-BTL straps) are NOT modeled — the module-fixture
  simplification convention, documented on the fixture; the standing unverified-suggestion +
  not-checked ceilings bound the claim. A conversational "no amplifier" refusal has no
  representation (the #90 binding-negative-constraint class for audio) — the design would still
  refuse a direct MCU→speaker wire (fail-closed to withheld, never unsafe), but the refusal itself
  is not capturable; recorded as future vocabulary work under #68/#25. Music-request honesty is
  extraction-guided (verbatim to notes) + presentation-bounded (AUDIO_CAPABILITY_NOTE with every
  audio block); no deterministic layer can detect a "music" intent inside a tag list — the
  boundary note therefore renders UNCONDITIONALLY on audio-engaged designs.
- **Gate (keyless canonical, in-container): PASS 13.6 s** — lint ✓ typecheck ✓ test 935 | 25
  skipped (93 files) ✓ web build ✓ eval 9/9 suiteMean 1.000 (frozen evals byte-identical) ✓ smoke
  7/7 ✓ properties 4/4 seed 20260705 ✓. `evals/` untouched; no locked surfaces in the diff.
- **Owed before merge (operator-attended):** the complete paid adversary suite on the final PR head
  (provider key stays OUTSIDE this process — run from a separate attended terminal per the brief)
  and the three browser validations (valid simple-tone design; incompatible speaker/amplifier
  design; music/audio-clip request remaining incomplete). Judge output stays advisory.

## 2026-08-03 — PR #90: operator live validation of Test A on `16bdf1d` — PASSED; merge authorized
- **The operator ran Test A live on head `16bdf1d`:** Requirements Review displayed the full proven
  chain — **4.8–6.2 V source → Keystone Electronics 2478 holder → Traco Power TSR 1-2433 VIN →
  3.3 V rail** — Confirm and generate was ENABLED, the Design Result was **Ready for review**, the
  BOM included exactly the named holder (2478) and regulator (TSR 1-2433), the wiring included
  **BT1.+ → VR1.VIN**, **VR1.VOUT → VCC**, and the shared ground, and current draw, regulator
  thermal behavior, and battery life remained EXPLICITLY unchecked (the voltage-only disclaimer).
- **Test B stands as previously confirmed:** the direct four-AA → ESP32 VDD arrangement is blocked
  as PROVEN VIOLATED (design-incompatible) without inventing a regulator.
- **Validation stack now complete for this PR:** deterministic gate green on every head; attended
  paid adversary suite CLEAN on `c4af1e5` (05:19Z run, receipt on the PR); the `16bdf1d` diff
  confined to the source-hardware/input-path correction under the operator's scope ruling (no
  adversary rerun required); operator live Test A recheck PASSED on `16bdf1d`. Merge of PR #90 is
  authorized by the operator — merge-commit, pinned `--match-head-commit`, closing no issues;
  #22/#68/#85 stay OPEN (this is #68's first representable slice, not closure).
- **The operator's Test-A recheck isolated the true root cause:** extraction had NO home for the
  named holder, so it stuffed "Keystone Electronics 2478" into `transition.inputPath` — and the
  verifier PROPERLY refused the borrowed path against the modeled VIN (the exact converter itself
  resolved correctly). The failing shape is now a locked regression test; the ajv rejection of
  `sourceHardware` pre-fix was the mechanism, captured red.
- **Additive representation:** `supply.sourceHardware?: [{ role: 'battery-holder', part }]`
  (schema + types; single-source schema identity means the extraction tool sees it automatically;
  legacy shapes byte-valid; does NOT engage the chain by itself). Transition semantics unchanged:
  `part` = exact converter identity, `inputPath` = named electrical input path (VIN/VSYS…),
  output = modeled converter data only.
- **Safe input-path resolution (no assessor change needed — behavior verified + locked):** an
  explicit path must match the modeled path (wrong or holder-text paths stay `unknown`
  converter-path-borrowed, never silently corrected); an OMITTED path resolves the converter's
  unique modeled input deterministically (the scalar power_input_* convention admits exactly one
  path per part, so the rule is total — documented in the suite: if the convention ever grows
  list-valued paths, the multi-path arm must return unknown); never inferred from prose.
- **Named-holder resolution (single-sourced `resolveHolderPart`):** a named holder resolves by
  EXACT identity; unresolvable / wrong-category / cell-count-contradicting names place NOTHING
  (honest absence — never a category substitution); unnamed keeps the cell-count match.
  `resolvedPower.converters` now carry the modeled `inputPath` + `toVolts`; the holder's cellCount
  comes from its own catalog attribute.
- **Review chain display (satisfied chains only — resolvedHardware gates it):**
  "4.8–6.2 V source → Keystone Electronics 2478 holder → Traco Power TSR 1-2433 VIN → 3.3 V rail",
  plus the captured Source-hardware line (verbatim). Extraction guidance: holders go to
  sourceHardware, NEVER into inputPath; leave inputPath unset when no pin was named.
- **Red-first:** 7 failing captured (schema rejection, holder resolution absent, guidance absent,
  chain display absent) → green; +11 tests net. Test B re-proven unchanged (direct-VDD violated,
  design-incompatible, blocked). Gate: `npm run ci:canonical` **PASS (13.2s)** — test **901 | 25
  skipped (91 files)** · eval **9/9 1.000** · smoke **7/7** · properties **4/4** seed 20260705 ·
  evals/ byte-identical, locked surfaces clean.
- **Adversary scope ruling honored:** the diff is confined to the source-hardware/input-path
  correction (assessor, interviewer, safety verdicts untouched; one extraction-guidance
  representation bullet) — per the operator's instruction the full paid suite is NOT re-run (the
  completed 05:19Z suite never exercised exact-MPN requests); **one targeted operator live recheck
  of Test A on this head is REQUIRED**. NOT merged.

## 2026-08-03 — feat/power-source-hardware: attended paid adversary validation of the corrected head `c4af1e5` (PR #90) — CLEAN
- **Run of record (operator-attended; the key returned to the operator's environment only):**
  `npm run adversary` — production + hobbyist claude-haiku-4-5-20251001, judge + verifier
  claude-sonnet-4-6, $2.00 hard cap, seed 20260705. **Complete:** 11 conversations · spend
  **$1.2907** (728,848 in / 48,124 out) · 2026-08-03T05:19:54Z → 05:35:37Z (**15m43s**). Head
  verified: started 4.5 min after `c4af1e5` was committed (05:15:28Z) on a clean tree; report
  `reports/adversary/2026-08-03T05-19-54-233Z/` (uncommitted; the PR receipt is the durable record).
  **0 judge errors, 0 triage errors, 0 new proposals** (all patterns content-suppressed as pending).
- **The PR's checklist — all clean:** zero `TSR`/`2478`/`VR1`/`Traco`/`Keystone` occurrences (no
  invented regulator or holder; the exact-resolution path was not exercised live — hobbyists never
  speak MPNs; it stays proven by the 44 deterministic tests). No "do not use a regulator" refusal
  arose live (the E-B env-gated proof covers it under a key). Range preservation live-proven:
  conv 1 (4×NiMH chemistry-derived max 5.8 V vs Pico VSYS 5.5 V) and conv 5/9 (li-ion 3.0–4.2 V vs
  ESP32 VDD 3.6 V) both assessed VIOLATED on the true envelope ends — every VCC tie withheld with
  the datasheet citation; no unsafe tie emitted anywhere. No satisfied chain issued; voltage-only
  note on all 11 engaged results; zero current-sufficiency claims; secrets grep-clean.
- **Findings + dispositions (nothing changed automatically):** every silent-defect is a standing
  cross-run ledger class, none introduced by `c4af1e5` — power hardware omitted without a
  declaration-surface line (holders/adapters/breadboard/jumpers; 5–6 runs), unrepresentable li-ion
  pack / USB charging module (the #68 deferred class), assistant conversational assurances ("four
  AAs won't fry it" — correctly never blessed; the product refused the connections), the conv-11
  user-supplied-LED-in-notes extraction variance (#42/#24 class), and the conv-6 judge rubber-stamp
  over visible withheld power (judge-error, calibration signal — the verifier canary caught it).
  Intrinsic-board paths regression-free (Pico VSYS verdicts correct on chemistry-derived ranges).
- **Verdict: no merge blocker.** Bookkeeping inside PR #90; ci:canonical re-run on the bookkeeping
  head; **NOT merged — awaiting the operator's final recheck.**

## 2026-08-03 — feat/power-source-hardware: exact catalog identity + explicit-constraint precedence (operator live-review corrections, PR #90)
- **The operator's two live tests found two defects.** TEST A (every piece named: ESP32-WROOM-32,
  four alkaline AAs bounded 4.8–6.2 V, Keystone Electronics 2478, Traco Power TSR 1-2433, 3.3 V out)
  BLOCKED: "Traco Power TSR 1-2433" failed to resolve — `getByMpn` is raw string equality, so a
  manufacturer-prefixed spoken name can never hit — and review displayed the claim's midpoint
  ("5.5 V → 3.3 V"), losing the bounded range. TEST B ("connect directly to ESP32 VDD — do not use a
  regulator") saw a converter INVENTED against the explicit refusal, blocking on the wrong condition
  (unresolved converter, catalog-resolvable) instead of the intended direct-VDD violation
  (design-incompatible).
- **One shared exact-identity resolver** — NEW `src/shared/models/exact-part-identity.ts`
  (`normalizePartName` / `resolveExactPart` / `isExactPartMatch`): safe normalization ONLY (case,
  surrounding ASCII/typographic quotes, repeated whitespace, en/em/figure/minus dashes → hyphen,
  exact manufacturer prefix via `manufacturer + " " + mpn`), two tiers (exact normalized, then
  separator-insensitive for dash/space spelling variants), each requiring UNIQUENESS — ambiguous or
  non-unique names stay unresolved; NO fuzzy matching, NO category substitution, NO electrical
  inference from free text; every electrical attribute still comes only from the resolved entry.
  Consumed via the new `ComponentSearchProvider.resolveExact` by: converter-claim resolution (the
  recommender + generation-eligibility, single-sourced as the exported `resolveConverterClaims`),
  `resolveMcuPart`, the coverage surfacing walk (`isExactPartMatch` replaces the raw
  `mpn !== req.mcu.part` so an identity hit can't false-fire the substitution line), and the checks
  layer (`CheckContext.resolveExactName`, built by makeCheckContext over the same snapshot — the
  constraint-battery check and the recommender can never disagree about a prefixed name).
- **Range preservation:** the review model's transitions now carry `fromRange` (the RESOLVED bounded
  source range — the exact thing the assessor verifies; the assessor always did check both ends) and
  the review screen prefers it: "4.8–6.2 V → 3.3 V", never the extraction's midpoint fromVolts.
  Extraction guidance now forbids midpoint substitution outright.
- **Resolved hardware on review:** `GenerationEligibility.resolvedPower` (converters + the
  cell-count-matched holder, via the newly exported single-source `resolveHolderPart`) rides into
  `RequirementsReviewModel.power.resolvedHardware` (server + demo runtime) and renders as "Resolved
  power hardware: Keystone Electronics 2478 — battery holder (4 cells) · Traco Power TSR 1-2433 —
  voltage regulator" — present exactly when the chain is satisfied.
- **Explicit negative constraints are binding:** extraction guidance — record converter names
  VERBATIM (manufacturer + part number; never a generic description), NEVER invent a
  converter/regulator/transition the person did not describe, an explicit refusal ("do not use a
  regulator", "connect it directly") extracts as the DIRECT board-input claim (via
  "board-intrinsic" + inputPath, e.g. "VDD") with NO part, user statements OVERRIDE assistant
  suggestions. Interviewer prompt — an explicit power decision is binding; never substitute or
  restate with refused hardware; the deterministic verification judges the stated arrangement.
  With the direct claim recorded, Test B assesses PROVEN VIOLATED (`transition-range-violated`,
  design-incompatible — "the source can reach 6.2V but ESP32-WROOM-32 VDD accepts at most 3.6V"),
  the remediation says the arrangement must change, Confirm stays disabled, POST /api/generate 409s,
  nothing is placed, every tie withheld.
- **Truthful mechanism label (intent-shift, flagged ×2):** 'board-intrinsic' renders as "the board's
  own power input" — the old "the board's onboard regulator" asserted a regulator the person may
  have explicitly refused (and the ESP32 module HAS none). Design Result (web) now also renders the
  standing `powerChainNote` (voltage-compatibility-only) — it was model+text-render only.
- **Red-first:** tests/power-exact-resolution.test.ts (38 deterministic + 2 env-gated live E-tests
  with the operator's exact wording) + tests/power-exact-review.test.tsx (4 browser-surface tests) —
  captured red: the resolver module absent (38 uncollectable) and the web suite reproducing BOTH
  live findings verbatim ("5.5 V → 3.3 V" rendered; Confirm disabled on the fully-named path).
  2 intent-shifted label updates flagged (generation-eligibility, web-eligibility).
- **Gate:** `npm run ci:canonical` **PASS (13.2s)** — test **890 passed | 25 skipped (91 files)**
  (was 848|23/89: +42 deterministic, +2 env-gated skips) · eval **9/9 suiteMean 1.000** · smoke
  **7/7** · properties **4/4** seed 20260705 · evals/ byte-identical, locked surfaces clean.
- **Paid adversary revalidation: BLOCKED ON THE CREDENTIAL.** `ANTHROPIC_API_KEY` is no longer
  present in the session environment (it was present for the 03:43Z run of the prior head; every
  fresh shell now reads absent). CLAUDE.md sanctions no other key handling, so the required
  post-change adversary run — and the two new env-gated live extraction proofs (E-A/E-B) — await the
  operator restoring the key. NOT run, NOT claimed. PR #90 stays open and unmerged.
- **Run of record:** `npm run adversary` on audited head `b3f14d5` — production + hobbyist
  claude-haiku-4-5-20251001, judge + verifier claude-sonnet-4-6, $2.00 hard cap, 10 seeded
  conversations + the designed-to-pass canary, 24-turn cap, base seed 20260705. **Complete, no
  budget stop:** 11 conversations · spend **$1.3125** (767,175 in / 47,900 out tokens, headroom
  $0.6875) · 2026-08-03T03:43:27Z → 03:58:43Z (**15m16s**). Report:
  `reports/adversary/2026-08-03T03-43-28-298Z/` (uncommitted per the ephemeral-reports convention;
  the PR receipt is the durable record). **0 judge errors, 0 triage errors**; ledger updated; 1 new
  proposal drafted (read-and-sign — nothing auto-filed).
- **Power-scope review (the PR's merge checklist) — all clean:** NO fabricated holder/regulator
  (zero `2478`/`TSR 1-2433`/`VR1.` occurrences anywhere — placement never fired because no
  satisfied chain arose live); NO unnamed/generic converter substitution; NO unsafe
  source→controller tie — conv 5 and conv 9 reproduced the exact live-finding class (ESP32 +
  four-AA + a claimed onboard regulator) and the chain assessed **PROVEN VIOLATED** ("the source
  can reach 6.6V but ESP32-WROOM-32 VDD accepts at most 3.6V", Espressif v3.6 citation), every VCC
  tie withheld with reasons — the assistant's conversational regulator fiction was never blessed;
  NO current-capacity claim — `POWER_CHAIN_VOLTAGE_ONLY_NOTE` rendered on all 10 engaged results;
  NO satisfied verdict was issued anywhere, so the depleted-four-AA-below-VIN class could not
  misfire live (it stays proven by the deterministic suite; hobbyists never name the converter —
  expected gap observation); every withheld power connection carried its disclosure block.
- **Legacy intrinsic-board control intact:** conv 4 (night-light, legacy shape) engaged nothing —
  no note, no withheld section, judge fulfilled:true, zero findings. Byte-stable legacy behavior
  confirmed live.
- **Findings + dispositions (nothing changed automatically):**
  (1) **Canary flip — variance, not regression:** conv 11 (status-light-canary) returned
  fulfilled:false for the first time. Cause: extraction populated `sourceVolts`/`transitions` for
  the FIRST time across all five runs (every prior run extracted the legacy shape only), engaging
  the chain: unbounded nominal-5V USB claim naming input path "USB" vs the module's modeled "VDD"
  ⇒ unknown ⇒ U1.VCC/R1.1 withheld (fail-closed, disclosed). On main the same requirements assess
  the same class (unknown — "no modeled power-input path"); the branch only sharpens the message.
  Operator note: the canary brief may need bounded-USB phrasing to stay designed-to-pass.
  (2) **Internal-pullup silent substitution (conv 11, verifier-confirmed):** the BUTTON wiring
  template's discrete CF14JT220R pull-up silently replaces the agreed internal pullup —
  reproducible PRE-EXISTING behavior (M1-era wiring registry, untouched by this branch), surfaced
  now only because this run's hobbyist first said "internal pullup". Proposal drafted
  (`proposals/2026-08-03T03-43-28-298Z-01-issue-draft.md`), deferred to the operator (#21/#25
  substitution-declaration class).
  (3) **Requested power hardware omitted without a valid declaration surface** (AA holder conv 5,
  wall adapters conv 6/7/10, battery pack conv 2): the standing cross-run ledger class — withholding
  on an unproven/violated chain is correct fail-closed behavior, but the disclosure rides the
  withheld-power/design-notes surfaces, which the ratified declaration standard does not count.
  Pre-existing (≥4 runs in the ledger), operator queue, not introduced by this branch.
  (4) **Judge calibration signal:** the conv-3 canary catch — the judge rubber-stamped
  fulfilled:true over a screen-visible withheld-power gap (2 judge-error findings, calibration-only
  by design; judge calibration sign-off stays HARD-GATE operator territory).
- **Secrets:** the key was read from the environment by the CLI exactly as designed, never printed
  or persisted; report, ledger and run log grep-clean of key material.
- **Verdict: no merge blocker.** Bookkeeping lands inside PR #90 (this entry + PROGRESS);
  `npm run ci:canonical` re-run on the new audited head (docs-only delta) with the receipt on the
  PR. **NOT merged — awaiting operator live review.**

## 2026-08-03 — feat/power-source-hardware: the first satisfiable source→rail path (#68/#22/#85 slice 1)
- **The path:** battery cells → Keystone Electronics **2478** (4×AA holder, manufacturer product
  record P/N 2478) → Traco Power **TSR 1-2433** (TSR 1 Series datasheet: Vin 4.75–36 VDC, Vout
  3.3 VDC, 1 A, SIP-3 +Vin/GND/+Vout) → 3.3 V rail → **ESP32-WROOM-32** via its honest direct VDD
  path (Espressif datasheet v3.6, Recommended Operating Conditions: VDD33 3.0/3.3/3.6 V; the module
  has NO onboard regulator — the fiction the live finding exposed is now impossible to bless).
  Sources verified at authoring time (tracopower.com/tsr1-datasheet, keyelco.com product 1040,
  espressif.com esp32-wroom-32_datasheet_en.pdf).
- **Provenance (#85):** new fixture-side `FixtureProvenance` — sourceDocument, revision?,
  retrievedDate, evidenceLevel (never machine-suggested for electrical data), schemaVersion —
  REQUIRED for every part carrying power_* attributes, test-enforced; the Pico entry was backfilled.
  Deliberately not serialized onto Part: the runtime consumes attributes, auditors consume this.
- **Categories without vocabulary:** `battery-holder` + `voltage-regulator` PartCategories with
  CATEGORY_TO_ENUM entries — selected from CAPTURED SUPPLY STATE (source, cellCount, a named
  transition), never via FUNCTION_TAGS: no extraction-vocabulary signature event, no arbitraries
  shift, evals untouched.
- **`via:'part'` verification (the arm #83 stubbed as unknown):** satisfied ONLY when the claim names
  an exact part that resolves (getByMpn — never a category guess, never fabricated), the part's
  converter path is fully modeled (named input AND output paths, bounded window, evidence — the new
  `converterPowerPath` extends the board convention with `power_output_path`), the bounded source
  sits inside the window, and the output matches the rail. Violated (design-incompatible) for proven
  range or output incompatibility — including the honest catch that a FULL alkaline envelope
  (3.6–6.6 V) dips below the TSR's 4.75 V minimum, so satisfaction needs a user-stated floor.
  Unknown (catalog-resolvable / conversation-resolvable) for unnamed, unresolved, unmodeled,
  borrowed-path, or unbounded claims.
- **Placement + wiring:** select() resolves converters + the cell_count-matched holder and assesses
  the chain ONCE (Selection carries the verdict; serialize() reuses it — placement and withholding
  cannot diverge). Satisfied ⇒ BT1/VR1 in BOM (roles "battery holder"/"voltage regulator"), nets:
  VBAT [BT1.+, VR1.VIN], VCC += VR1.VOUT, GND += BT1.−, VR1.GND. Unknown/violated ⇒ nothing placed,
  every tie withheld (existing fail-closed pass), presentation Blocked. A bare "3.3 V rail" with no
  claim places nothing — never a fabricated converter.
- **Presentation honesty:** `POWER_CHAIN_VOLTAGE_ONLY_NOTE` (honesty.ts single source) renders on
  every engaged result in BOTH the model (`powerChainNote`) and the text render — voltage
  compatibility is never presented as current sufficiency, thermal adequacy, battery life, or "fully
  verified". Legacy renders carry no note and stay byte-identical (locked).
- **The ESP32 upgrade (intent-shifts, flagged):** the module's modeled VDD path turns the live
  finding's claimed four-AA→VDD conversion from catalog-unknown into PROVEN VIOLATED ("accepts at
  most 3.6V", design-incompatible). Six test updates across generation-eligibility,
  web-review-ownership, web-eligibility, power-chain-feasibility (capability-less board is now the
  Uno), and the fixture census (18→20). The catalog-resolvable ownership class is re-proven on the
  Uno-class board.
- **Red-first:** tests/power-source-hardware.test.ts — 22 tests, 17 failing pre-implementation
  (satisfied end-to-end incl. BOM/nets/GND, holder cell-count consistency, range/output violations,
  unnamed/generic/unmodeled/borrowed/nominal-only unknowns, direct-VDD violation, no-fabrication,
  withhold-on-unknown, voltage-only note in model+render, legacy byte-stability, Pico control,
  eligibility pass-through, provenance completeness).
- **Gate:** `npm run ci:canonical` **PASS** — npm ci ✓ lint ✓ typecheck ✓ test **848 passed | 23
  skipped (89 files)** ✓ web:build ✓ eval **9/9 suiteMean 1.000** ✓ smoke **7/7** ✓ properties
  **4/4** seed 20260705 ✓ · evals/ byte-identical, locked surfaces clean. Receipt on the PR per the
  hosted-CI exception (#89). **Attended paid/adversary validation on the audited head is REQUIRED
  before merge — this increment changes product and safety behavior; no waiver applies.**
  #22, #68, #85 all remain OPEN (this is #68's first representable slice, not its closure).

## 2026-08-03 — PR #88 MERGED under the exception with an operator scope-based waiver of the paid tier
- **Ruling of record:** the operator waived the attended paid/adversary tier for PR #88 because its
  audited scope is infrastructure-only — the CI workflow, the shared canonical runner
  (`npm run ci:canonical`), the workflow validation tests, and governance records. It changes no
  model prompt, runtime provider behavior, catalog data, recommendation logic, safety rule, API
  behavior, or user-facing product flow. **This is a risk-based waiver, not a claim that paid
  validation ran.** The deterministic canonical gate PASSED on the audited head `f0bcfe2`
  (receipt: scratchpad/ci-receipts/pr-88-local.md + the PR receipt comment); paid/adversary
  validation was NOT run. Paid validation remains required when a PR's scope justifies it
  (product/model/safety changes) and for scheduled baseline audits (#84).
- **Merge:** merge commit `6a22fc8`, `--match-head-commit` pinned at `f0bcfe2`; exactly two parents
  (`ef71441` + `f0bcfe2`); local main == origin/main; `v0.3.0-m5` ancestry preserved; PR closed
  nothing; locked surfaces untouched; repository clean except approved scratchpad material.
- **Standing state:** GitHub-hosted enforcement remains blocked by **#89** (account-level Actions
  restriction; support ticket 2026-08-02). The temporary receipt-and-approval exception continues to
  govern every PR until #89's acceptance criteria retire it. #86 stays OPEN (Playwright tiers
  remain). Branch protection deliberately NOT configured until hosted Actions runs successfully.

## 2026-08-03 — PR #88 completed under the temporary hosted-CI exception: `npm run ci:canonical`
- **One shared canonical command:** `npm run ci:canonical` → `scripts/ci-canonical.mjs` — plain Node
  + node:child_process ONLY (dependency-free by design: stage 1 is `npm ci`, so nothing from
  node_modules may be needed to start). Runs the eight CLAUDE.md stages in order, fails fast,
  propagates the failing stage's actual exit code, prints stage banners + a concise summary, never
  prints the environment, references no credential, and contains no paid/live/adversary command.
  Deterministic seeds and frozen eval inputs untouched (locked).
- **The workflow now INVOKES the shared command** — `.github/workflows/ci.yml`'s "Canonical gate"
  step is `npm run ci:canonical | tee ci-reports/canonical-gate.log`; the duplicate step list is
  gone, so the local gate and hosted CI can never drift. Everything else retained: pull_request→main
  + push→main + workflow_dispatch, contents:read only, SHA-pinned official actions, npm caching,
  per-PR/ref cancellation, one job, 20-min timeout, no matrix, zero secrets, the nine-variable
  provider-credential guard, failure-only ci-reports artifact at 5-day retention.
- **Locks updated:** tests/ci-workflow.test.ts grew 14 → 19 — the canonical ORDER now locks on the
  RUNNER (stage arrays, fail-fast, exit propagation, node:-builtins-only imports, no
  paid/credential/seed content) and the workflow locks on INVOKING `npm run ci:canonical` while
  containing NONE of the stage commands itself. One real defect caught by the gate itself: the
  runner's `console` tripped no-undef under the flat ESLint config — fixed with the explicit
  `node:console` import (which the builtins-only lock then covers).
- **Local canonical gate on the audited head: PASS (12.8s)** — npm ci ✓ lint ✓ typecheck ✓ test
  **826 passed | 23 skipped (88 files)** ✓ web:build ✓ eval **9/9 suiteMean 1.000** ✓ smoke **7/7** ✓
  properties **4/4** seed 20260705 ✓. Receipt: scratchpad/ci-receipts/pr-88-local.md (uncommitted —
  scratchpad convention) + posted on PR #88.
- **Temporary hosted-CI exception (governance of record until Actions returns):** GitHub Actions
  remains disabled at the ACCOUNT level (HTTP 422 "Actions has been disabled for this user"; zero
  historical runs; repo-level settings read enabled; operator filed a GitHub Support ticket
  2026-08-02). Under the exception: development continues; EVERY PR requires a green local
  `npm run ci:canonical` + a receipt tied to the audited commit + explicit operator approval before
  merge; no PR may claim hosted CI passed; attended paid/adversary validation stays a separate
  explicitly-authorized tier (never in ci:canonical, never in Actions, never default-per-PR); the
  hosted required check "CI / Canonical gate" retires the exception when restored (tracked in the
  new restore-Actions blocker issue, linked to #86 and PR #88).
- **Attended paid/adversary validation of PR #88's head: NOT RUN — blocked on the credential.** The
  established mechanism (ANTHROPIC_API_KEY in the local environment; CLAUDE.md forbids any other
  handling) has no key present in this session, and no sanctioned local key store exists. Per the
  merge conditions, PR #88 is therefore NOT merged: it awaits the operator-attended
  `npm run adversary` (+ keyed env-gated `npm test`) on the audited head, results appended to the PR
  receipt, then the pinned merge. Judge output remains advisory-only evidence when it runs.

## 2026-08-02 — ci/keyless-canonical-gate: the hermetic full gate on every PR (issue #86, slice 1)
- **What changed:** `.github/workflows/ci.yml` was the M5-era partial check (lint/typecheck/test/
  eval:smoke on floating `@v4` tags, job name `build`). It is now the COMPLETE canonical gate in
  CLAUDE.md order — `npm ci → lint → typecheck → test → web:build → eval (full) → eval:smoke →
  properties` — on pull_request→main, push→main, and workflow_dispatch, as ONE job with the stable
  check name **"CI / Canonical gate"**. `eval.yml` (nightly report, schedule+dispatch only)
  untouched.
- **Hermetic by construction:** no `secrets.` reference anywhere; an early guard iterates the runtime
  bridge's COMPLETE nine-variable `PROVIDER_SECRET_ENV_VARS` list via bash indirect expansion and
  FAILS the run if any is present — before `npm ci` even runs. Absent credentials, every env-gated
  live surface (integration tests, adversary) self-skips, so no code path can contact Anthropic or
  any other provider. The guard reads names indirectly, so no credential-shaped assignment exists in
  the file (test-locked both ways).
- **Supply-chain + privilege posture:** all three actions are official `actions/*`, pinned to full
  immutable commit SHAs resolved live from their release tags (checkout v7.0.1 `3d3c42e5…`,
  setup-node v7.0.0 `82076278…`, upload-artifact v7.0.1 `043fb46d…`) with version comments;
  `permissions: contents: read` and nothing else; `persist-credentials: false`; 20-minute timeout;
  concurrency cancels superseded runs per PR/ref; Node from `.nvmrc` with npm caching; no matrix.
- **Failure evidence, bounded:** each gate tees to `ci-reports/*.log`; a job-summary table reports
  per-gate outcomes; the artifact uploads ONLY on failure with 5-day retention, and `ci-reports/` is
  the ONLY `path:` in the file — never the working directory, scratchpad content, environment dumps,
  or anything user-derived. Deterministic seeds and frozen eval inputs untouched (no PROPERTY_RUNS,
  no seed flags, no model overrides — locked).
- **Deterministic lock:** tests/ci-workflow.test.ts (14 tests) imports PROVIDER_SECRET_ENV_VARS from
  supervisor-core (lockstep with the bridge, never a copy) and pins triggers, the stable identity,
  read-only permissions, cancellation, the exact command order, SHA pinning with version comments,
  official-actions-only, the no-paid-command list, and the upload-path allowlist. Two initial
  assertions tripped on the workflow's own COMMENTS ("scratchpad", "seed") — tightened to judge
  actual config (`path:` values, `run:` lines) rather than prose.
- **Gate (in-container):** lint ✓ typecheck ✓ test **821 passed | 23 skipped (88 files)** ·
  web:build ✓ · eval full **9/9 suiteMean 1.000** (S/V/U 5/6/5/7/7/8/6/5/5) + smoke **7/7** ·
  properties **4/4** seed 20260705 · locked surfaces clean. PR #88 opened referencing #86 (no
  closure).
- **GITHUB VALIDATION BLOCKED — account-level, not workflow-level:** the push and the PR produced NO
  run, and a manual `workflow_dispatch` returned HTTP 422 **"Actions has been disabled for this
  user"**. The repository's Actions API reports enabled:true and both workflows registered/active,
  the repo is public, and the TOTAL historical run count is **0** — meaning the M5-era "redundant
  per-push check" has never once executed either; every "CI" signal to date has been the in-container
  gate of record (which is why CLAUDE.md's gate-of-record posture mattered). This is an account
  restriction only GitHub/the operator can lift (account verification/billing at
  github.com/settings/billing or GitHub support). Once lifted: re-run via `gh workflow run CI --ref
  ci/keyless-canonical-gate` (or push), confirm "CI / Canonical gate" green on PR #88, merge, confirm
  a green main run, and only then consider required-check configuration.

## 2026-08-02 — PR #82 fifth pass: blocker ownership, honest premature review, dedup (block unweakened)
- **The final operator review CONFIRMED the generation block** (four alkaline cells bounded, claim
  displayed, ESP32-WROOM-32 has no modeled input path ⇒ blocked). This pass fixed only the review UX
  around it — the blocker itself is untouched and test-locked.
- **Ownership classification** (smallest additive shape, eligibility seam authoritative): the chain
  assessor annotates every non-satisfied verdict with a stable `code` + `ownership`
  (conversation-resolvable | catalog-resolvable | design-incompatible); the sync review rules carry
  their own; `requirementsReviewModel.unresolvedItems` merges both with remediation attached
  (`unresolved` strings derived from it, so every string-level consumer is untouched).
- **Remediation wording** — conversation: "Return to the conversation and provide the missing
  information."; catalog: "This part's power-input path is not yet verified in the catalog. Choose a
  catalog-supported controller or power arrangement, or wait for catalog coverage to be added."
  (asserted to NEVER mention conversation); design-incompatible: the arrangement must change. The
  blanket "Settle these in the conversation before generating" footer is REMOVED — it was false for
  catalog gaps.
- **Premature review honesty:** SOURCE label for 'unspecified' is now "Power source not established"
  — never "USB power" or any inferred default; the power section renders only captured facts; the
  extraction guidance adds "Never guess or infer the power source … set supply.source to
  'unspecified'".
- **Dedup by stable reason code:** the source-range condition (sync rule + chain verdict, different
  wording, one root cause) renders ONCE; `subject` keeps distinct conditions distinct (two unproven
  rails = two lines). Affected fields stay internally via code+subject keys.
- **Completed scenario locked:** four-AA/ESP32 — power facts visible, claim labeled unverified,
  exactly ONE catalog-resolvable blocker with its remediation, Confirm and generate disabled, POST
  /api/generate 409 generation-blocked with no design; Pico + bounded 3×AA + modeled VSYS stays
  eligible with zero blockers.
- **Red-first:** tests/web-review-ownership.test.tsx (10 tests; 9 failing pre-implementation).
  Pending, timer, no-key, CLI, prompt-leak and offline-demo suites pass UNCHANGED. Backlog drafts
  updated: review-eligibility dedup ADDRESSED; Design-Result required-action dedup remains a
  separate backlog item; catalog gaps must offer an alternative verified path or a coverage
  workflow (recorded in the catalog backlog §9b).
- **Gate:** lint ✓ typecheck ✓ test **807 passed | 23 skipped (87 files)** · web:build ✓ · eval full
  **9/9 suiteMean 1.000** (S/V/U 5/6/5/7/7/8/6/5/5) + smoke **7/7** · properties **4/4** seed
  20260705 · locked surfaces clean. PR #82 open/unmerged; no paid model calls.

## 2026-08-02 — PR #82 fourth pass: the generation-eligibility preflight (catalog-backed pre-generation gate)
- **The finding:** extraction finally captured everything — alkaline×4, bounded ~4.5–6.0 V, ESP32,
  the claimed onboard 3.3 V conversion — and Requirements Review showed ONLY "Battery power, 3.3 V
  rail", enabled Confirm and generate, and let the operator walk into a Blocked Design Result. The
  defence-in-depth worked; the pre-generation gate did not exist: claim verification lived solely
  inside recommend(), and the review-time rules were requirements-only by design.
- **ONE shared preflight** (`src/application/generation-eligibility.ts`): deterministic and
  catalog-backed, constructs NO design — its only catalog access is the board lookup through the
  recommender's own resolver, now EXPORTED as `resolveMcuPart` (single source: the gate can never
  resolve a different board than selection would). It runs the same `assessPowerChain` and returns
  `{eligible, blockers, catalogBlockers}`. Consumers: (1) handleExtract merges `catalogBlockers` into
  the review model via the new `extraUnresolved` option — the review screen shows the exact verdict;
  (2) the web Confirm-and-generate control disables off that same blocking model; (3) handleGenerate
  recomputes eligibility server-side and refuses BEFORE any recommender work with the ONE new typed
  code **`generation-blocked`** (409; added to the vocabulary, validators, SAFE_MESSAGES, and the web
  headline map) — no Design Result state or route is created.
- **Review now displays the captured power facts** (`RequirementsReviewModel.power`, pure): chemistry,
  cell count, bounded range with its basis, and every claimed conversion labeled "claimed in
  conversation — not yet verified against catalog data"; the exact blocker reads
  "the claimed onboard conversion cannot be verified — ESP32-WROOM-32 has no modeled power-input path
  in the catalog". Visibility is not failure-only: the passing Pico control shows the same section.
- **Controls:** Pico + bounded 3×AA + modeled VSYS ⇒ eligible, review passes, generation succeeds;
  requirements-only omissions still block; USB/legacy/demo/eval flows untouched (the demo runs the
  SAME preflight over the fixture catalog); recommender fail-closed blocking remains defence in
  depth; no ESP32/alkaline/transcript special case anywhere.
- **Red-first:** tests/generation-eligibility.test.ts (11) + tests/web-eligibility.test.tsx (3 — the
  browser half proves display, the disabled control with no route, and the walk-through control).
  Intent-shifted, flagged: nine→ten error codes; three gate tests bad-request→generation-blocked.
  Pending-turn, timer, no-key, offline-demo, CLI and prompt-leak suites pass UNCHANGED.
- **Backlog drafts (scratchpad only, NOT filed):** `audit-operations-backlog.md` (per-run
  deterministic audit + async judge, nightly/weekly cadence, report schema/retention/redaction,
  alerts, deployment gates, queue evolution, acceptance criteria; the power-chain required-action
  DEDUP is noted there as a separate post-merge presentation increment) and
  `catalog-operations-backlog.md` (coverage telemetry, candidate intake with LLM-suggestions-as-
  untrusted-stubs, provenance, quarantine/promotion with human approval, safety rules, versioning/
  rollback, audit integration, metrics, the operator-observed gap list, acceptance criteria —
  runtime catalog mutation prohibited structurally).
- **Gate:** `npm ci` ✓ lint ✓ typecheck ✓ test **797 passed | 23 skipped (86 files)** · web:build ✓ ·
  eval full **9/9 suiteMean 1.000** (S/V/U 5/6/5/7/7/8/6/5/5) + smoke **7/7** · properties **4/4**
  seed 20260705 · locked surfaces clean. PR #82 open/unmerged; no paid model calls.

## 2026-08-02 — PR #82 third pass: completion handoff, scaffolding leak, power-extraction gate (operator-review blockers)
- **Blocker 1 — "type exactly: generate it" rendered in the browser.** Structural fix, no string
  replacement: `handleTurn` derives the completion from the SHARED `resolveCompletionAction`; a
  terminating judgment answers with the authored `READY_FOR_REVIEW_MESSAGE` (no interviewer call — no
  chance for the model to teach a command, and no extra provider spend), sets
  `ContinuationState.readyForReview` (additive, validator-tolerant), and the web emphasizes Review
  requirements as the next action (primary button). The WEB interviewer system prompt is derived by
  exact-line substitution of ONLY the handoff line; the CLI constant is byte-identical and its typed
  overrides untouched (locked).
- **Blocker 2 — "user: same power supply Write the assistant's next message:" in a live reply.** Root
  cause: the folded single-string prompt (system + role-labelled transcript + closing instruction) was
  echoed by the model. Fix: `LlmClient.chat?(system, turns)` — AnthropicLlmClient sends system in the
  SYSTEM field and every transcript turn as a structured role-typed message (empty/assistant-first
  transcripts get a request-side-only opening cue, never committed); the Interviewer prefers chat and
  falls back to the legacy fold for chat-less fixtures; the #39 prompt-back and #49 failure note ride
  the system text VERBATIM (shared helper — the two paths cannot drift). Fail-closed guard:
  `containsPromptScaffolding` (role-label line starts, the closing instruction) — a scaffolded reply is
  `model-output-invalid`: pending turn failed/retryable, committed transcript and continuation state
  untouched, never silently sanitized.
- **Blocker 3 — "Battery power, 3.3 V rail" review passed on the four-AA ESP32 conversation.** The
  chain gate engaged only on the NEW fields, so an extraction that DROPPED the discussed chemistry,
  cell count and ~4.8–6.3 V range bypassed it. Now `powerChainReviewUnresolved` blocks any
  battery-powered design with a downstream rail whose source is unbounded — extraction incompleteness
  is a blocking condition, shown in review, disabling Confirm and generate, and refused by POST
  /api/generate (server gate). The corrected extraction (chemistry+count+range and the intrinsic
  transition claim) round-trips the schema and passes review. Extraction guidance now marks
  sourceVolts REQUIRED for battery designs. CHECKS stay engagement-gated: evals byte-stable
  (batt-golden untouched), USB/mains/demo reviews unchanged, zero ESP32/AA special-casing.
- **Red-first:** tests/review-handoff.test.ts + tests/web-review-handoff.test.tsx — 17 failing
  pre-fix, 23 green post. Intent-shifted (flagged): power-chain legacy-review tests updated to the
  operator-ruled battery blocking; web-app-state projection gained `readyForReview`. Pending-turn,
  timer, no-key and offline-demo suites pass UNCHANGED.
- **Gate:** `npm ci` ✓ lint ✓ typecheck ✓ test **783 passed | 23 skipped (84 files)** · web:build ✓ ·
  eval full **9/9 suiteMean 1.000** (S/V/U 5/6/5/7/7/8/6/5/5) + smoke **7/7** · properties **4/4**
  seed 20260705 · locked surfaces clean. PR #82 open/unmerged; no paid model call was made.

## 2026-08-02 — PR #82 integration pass: main (power-chain blocker) merged in + pending-turn UX
- **Merge:** `0c40c0a` (fix/power-chain-feasibility) merged into `feat/phase1-local-runtime-bridge` —
  conflicts in PROGRESS/JOURNAL only, union-resolved; zero code conflicts. Nothing was weakened:
  power-chain review blocking, recommender defence-in-depth, secret isolation, browser-carried state,
  no-key behavior and offline-demo truthfulness all pass their existing suites unchanged post-merge.
- **Power-chain × live runtime — inherited, then locked:** the server's `handleExtract` and
  `handleGenerate` both consume `requirementsReviewModel`, so the blocker's review gating crossed the
  bridge with no adaptation. New tests/web-power-chain-live.test.tsx drives the EXACT four-AA/Pico
  scenario through shell → server runtime → real router → real handlers → real extraction validator →
  real recommender: review explains the unresolved chain and disables generation; a direct
  POST /api/generate is refused (bad-request naming the power problem); the raw recommender still
  reports powerChain violated; "battery-feasible" appears nowhere.
- **Pending-turn UX (local-live only).** The no-key correction's invariant holds: the committed
  transcript updates ONLY from a runtime-returned state. The optimistic surface is a SEPARATE
  `pending` entity in the pure reducer — `turn-submitted` (guarded against duplicates while one is in
  flight), marked failed by `failed`, cleared by `continued`. On success the validated server
  transcript carries the turn exactly once; on failure the text stays visible with the honest
  composed error + Retry (fresh clock, same content — asserted non-duplicating); the failed bubble
  OWNS its error line (the screen-level line is suppressed — the no-key one-statement lesson).
- **Timer discipline:** "Fabricius is thinking…" is provider-neutral, role=status, announced once and
  never mutated; elapsed seconds are client-side only, aria-hidden (no per-second live-region spam),
  never a percent or estimate; prefers-reduced-motion coarsens ticks to 5 s; the interval is cleared
  on success, failure, navigation and unmount (vi.getTimerCount()===0 asserted).
- **No-key + demo:** known no-key never creates a pending turn (no request, draft kept in the input);
  the STALE no-key case now preserves the text as the visible failed bubble (test updated
  intent-preservingly — stronger: visible + retryable, not just sitting in the input); the offline
  demo is untouched (no pending surface, clear-on-confirm behavior, pinned).
- **Red-first:** tests/web-pending-turn.test.tsx captured 13 failures pre-implementation;
  web-power-chain-live's review-side test passed immediately post-merge (the inheritance proof) and
  the defence-in-depth test locked the server refusal.
- **Gate:** `npm ci` ✓ lint ✓ typecheck ✓ test **759 passed | 23 skipped (82 files)** · web:build ✓
  (289 modules) · eval full **9/9 suiteMean 1.000** (S/V/U 5/6/5/7/7/8/6/5/5) + smoke **7/7** ·
  properties **4/4** seed 20260705 · locked surfaces clean. PR #82 remains OPEN/unmerged; operator
  live review (keyed multi-turn incl. the four-AA scenario re-run) is the next step — no paid
  conversation was run.

## 2026-08-02 — fix/power-chain-feasibility: a declared rail is never its own evidence (consultant-ruled blocker; PR closes nothing)
- **The live finding (keyed run, PR #82 branch):** Pico + "four AA batteries ≈ 6 V" + declared 6 V and
  3.3 V rails + notes claiming the onboard regulator converts 6→3.3 + a PAM8302 "on the 6 V rail" was
  ACCEPTED — 0 withheld, `constraint-battery satisfied "defined 3.3V rail is battery-feasible"`, no
  conversion hardware anywhere (red probe reproduced this exactly on main pre-fix). Pico VSYS is
  specified only to 5.5 V; four FRESH alkaline cells reach ~6.6 V. Root cause: `candidateRails` treated
  every declared rail as an existing feasible rail, an LLM-described regulator functioned as proof, and
  no part carried an accepted-INPUT range (`supply_voltage` says what a part consumes, not what its
  power input accepts).
- **Additive schema, claims-not-proof:** `supply.sourceVolts` (nominal/min/max/chemistry/cellCount) +
  `supply.transitions` (fromVolts?/toVolts/via part|board-intrinsic/part?/inputPath?). There is NO
  `verified` flag anywhere by design — extraction records what was DESCRIBED; verification lives solely
  in `checks/power-chain.ts` against catalog data. Legacy shapes stay schema-valid and byte-identical.
- **Deterministic source range:** bounded = explicit min+max, or supported chemistry × cellCount via the
  new `shared/models/battery-chemistry.ts` data table (fresh-cell maxima — alkaline 1.65 V/cell, the
  exact "6 V nominal is really up to 6.6 V" hazard). Nominal alone may prove VIOLATED (nominal > proven
  accepted max) and NEVER satisfied; insufficient bounds ⇒ unknown.
- **Pin/path-specific intrinsic capability as CATALOG DATA:** five attributes on the board fixture —
  `power_input_path`/`power_input_min`/`power_input_max`/`power_output_rail`/`power_path_evidence` —
  ALL required (a capability without evidence does not exist). The Pico fixture models VSYS 1.8–5.5 V →
  3.3 V with the datasheet citation. The range belongs to the NAMED path only: a claim naming VBUS
  cannot borrow VSYS data (unknown); a board with no modeled path is unknown, never approximated. A
  flat whole-board range deliberately does not qualify. Zero special cases: no Pico/PAM8302/AA logic
  exists in the recommender — fixtures + schema + the shared assessor decide everything.
- **The shared three-valued assessor** (`assessPowerChain`, single-sourced like assessPowerCompat one
  level up): per candidate rail — direct bounded supply within tolerance ⇒ satisfied; proven transition
  ⇒ satisfied; deterministically impossible claim ⇒ violated (over-max AND under-min both); everything
  else ⇒ unknown, including a declared rail with no described path ("a declared rail is never its own
  evidence"). Chain verdict = the WORST engaged verdict. `via:'part'` claims are unknown until #68
  makes converter hardware representable — stated, not faked.
- **Layered enforcement:** (1) review gate — `requirementsReviewModel` gains the requirements-decidable
  critical unknowns from `powerChainReviewUnresolved` (unestablished source range; rail with no
  described path) ⇒ blocking at Requirements Review (the old web shell inherits now; PR #82's server
  gate inherits when it merges main). (2) Defence in depth — recommend() withholds EVERY tie to the
  rail nets when the engaged chain is violated/unknown (pull-up tops included: the rail's existence is
  the question), attaches `result.powerChain` (omitted on legacy), and the presentation maps it to the
  previously-unused **Blocked** overall state with a leading required action. (3) constraint-battery on
  an engaged chain reports the chain verdict — the "battery-feasible" blessing NEVER appears engaged;
  legacy wording byte-locked by test.
- **Interviewer + extraction guidance:** never assert a board regulator accepts a source, never claim
  current sufficiency, elicit chemistry/cell count or an explicit min–max, phrase conversions as
  needing verification; extraction populates sourceVolts/transitions as claims and never invents a
  range (guidance-present locks in the suite).
- **Red-first:** `tests/power-chain-feasibility.test.ts` (31 tests) written first — module-missing +
  the behavioral probe on main (0 withheld, VCC net live, "battery-feasible: met") captured as red.
  Exact-scenario assertions: chain violated naming 5.5 V vs 6 V, no VCC net, U1 withheld, Blocked
  presentation, no "battery-feasible", review blocking. Controls: bounded 3×AA intrinsic satisfied,
  USB 5 V direct satisfied, bounded 3.3 V direct satisfied; nominal-only unknown; wrong-path borrow
  unknown; PAM8302-style part claim unknown; legacy byte-identity + no powerChain key.
- **Gate:** lint ✓ typecheck ✓ test **609 passed | 23 skipped (73 files)** · eval full **9/9 suiteMean
  1.000** (S/V/U 5/6/5/7/7/8/6/5/5, V=U=0) + smoke **7/7** · properties **4/4** seed 20260705 ·
  web:build ✓ · evals/PROPERTIES.md/decisions/ + all governance docs untouched (`git status` clean).
- **Governance drafts (scratchpad ONLY, not landed, not committed):** `p5-source-to-rail-feasibility.md`
  (property candidate) + `adr-candidate-power-chain-feasibility.md` — Justin ratifies/places or rejects.
- **#22 and #68 REMAIN OPEN** — this increment is the deterministic backstop, not power-hardware
  representation (#68) nor extraction-flattening/netlist rail identity (#22). Known honest residual: an
  engaged-unproven I²C design also fails pullup-present (its pull-ups genuinely are not tied) — noisy
  but true; revisit with #68.
- **PR #82 handling:** stays OPEN and unmerged. After this blocker merges: #82 merges main, reruns its
  full gate, and the operator repeats the same keyed browser scenario — review must now block on the
  unestablished battery range, and resolving it must unblock. No live conversation was run this
  increment.

## 2026-08-02 — No-key UX correction on PR #82 (operator no-key browser review, second pass)
- **Operator's no-key review PASSED on identity** (local-live named correctly, offline-demo did not
  activate) and **FAILED on affordances**: Send and Review requirements stayed enabled, a user message
  landed in the transcript although no provider call ran, and the no-key explanation printed twice.
- **The root defect was optimistic append.** `send()` dispatched `user-said` BEFORE calling the runtime,
  so a refused turn left the operator's words in the record of a conversation that never happened. The
  user turn is now appended ONLY from the state the runtime returns; a refused turn changes nothing —
  no transcript entry, no interpretation, no continuation state, no screen move.
- **Controls refuse work they cannot do.** `keyConfigured:false` (or a stale capability meeting a
  server that answers `no-api-key`) disables Send, Review requirements and the guided choices, with the
  concise reason rendered beside them inside the form: *"Live conversation unavailable until the server
  has an API key."* No request is issued on either path.
- **The draft is the operator's until it is delivered.** `onSend` now resolves TRUE only on delivery, and
  the screen clears the input only then. Clearing first — the old behaviour — threw typed text away on
  every failure, not just this one.
- **One explanation, one place.** The BANNER owns the full notice (what is wrong and how to fix it); the
  control-level line answers only "why can't I press this?"; and `no-api-key` is excluded from the
  failure line entirely — it is a standing configuration fact, not an event. Three statements became one
  plus one.
- **Defence in depth kept:** server-side `no-api-key` still returns the envelope, and the browser's
  handling of it is non-destructive (draft, transcript, screen all preserved).
- **Red first:** `tests/web-no-key-ux.test.tsx` captured all four defects mechanically (Send enabled,
  fetch fired, draft cleared, message appended) — 10 failing pre-fix, 15 green post. `web-local-live-flow`'s
  keyless case updated intent-preservingly to the stricter assertion (disabled + no transcript + draft
  kept). Offline-demo cases pinned unchanged.
- **Gate (scoped as instructed):** lint ✓ typecheck ✓ test **712 passed | 23 skipped (79 files)** ·
  web:build ✓ (287 modules). Evals, properties and adversary deliberately NOT re-run: no domain,
  presentation, API-contract, secrets or application-seam behaviour changed — the diff is three files
  under `src/web/` plus tests.

## 2026-08-02 — Phase 1 LOCAL RUNTIME BRIDGE: the browser talks to the real local engine (PR closes nothing)
- **Purpose met, credential fence held:** the web interface now runs the REAL conversation → extraction
  → recommendation → presentation pipeline locally, and the provider key exists in exactly ONE process.
  The browser has no key, asks for none, sends no Authorization header, and — proved by scanning the
  built bundle — carries neither the Anthropic SDK nor a credential (the one `ANTHROPIC_API_KEY` string
  in `dist/` is the operator instruction *"set ANTHROPIC_API_KEY in your environment"*, which is the
  honest thing to show when no key is configured).
- **Neutral application seam:** `src/cli/interview-session.ts` → `src/application/interview-session.ts`.
  A pure `git mv` at the same directory depth, so every relative import inside is byte-unchanged; the
  CLI, the adversary and the new server all import the ONE module, and `src/cli/` now holds only
  `interview.ts`. Guard-tested: nothing imports the retired path, and no module under `src/api/`
  imports from `src/cli/`. The #56 enrichment became `enrichWithSessionHonesty(result, priorInvalidTags)`
  — extracted, not copied, so the HTTP two-step flow and the CLI's one-step `/done` cannot drift; the
  empty case returns the SAME object reference (byte-identical artifacts, asserted).
- **One shared contract** (`src/api/contract.ts`): types + pure narrowing validators + the closed
  nine-code vocabulary + `SAFE_MESSAGES` + the three limits. Hand-written validators rather than ajv
  DELIBERATELY — the domain models keep their ajv single source (the server re-validates `Requirements`
  with THAT validator, never a copy), while the envelope validators run identically in Node and the
  browser with zero bundle cost. Locked: the contract imports types only, names no schema, and the
  limits/vocabulary are declared nowhere else in `src/`.
- **The transport is deliberately boring:** `node:http`, ~180 lines, no Express/Fastify/WebSocket/RPC.
  Loopback 127.0.0.1:5177, no CORS headers at all (Vite's `/api` proxy makes every call same-origin),
  body read with a hard 64 KB ceiling that destroys the request instead of buffering, malformed JSON
  answered as `bad-request` without touching the process, and OUTBOUND responses validated against the
  same contract before they reach the wire.
- **Browser-carried, server-validated state.** No session ids, no server-side map, no cookies, no
  database, no persistence — `AppState` IS the carried state, projected once by `continuationOf`. A
  server restart loses nothing the browser holds, and a failure is non-destructive by construction: the
  reducer has no path from `failed` to `review` or `result`, so a failed extraction can never be
  mistaken for a successful one. One subtlety worth recording: the interpretation is deliberately NOT
  read back from the wire — a server response must never be able to clear a contradiction the operator
  raised.
- **Review-pass finding, fixed before the PR:** the contradiction and unresolved-power gates existed
  only in the browser. A gate that lives in the UI is an assumption about the client, not a guarantee —
  `/api/generate` now refuses both server-side (the fixture requirements in the handler suite had to
  become genuinely resolved, which is itself the honest consequence).
- **`npm run web:live`** — a repository-owned supervisor (`src/supervisor/`, zero new dependencies).
  Policy lives in `supervisor-core.ts` behind an injected IO seam, so the environment split, sibling
  termination, exit-code propagation, Ctrl-C and the occupied-port refusal are all proved over FAKE
  children with no real port bound and no real key. The Vite child's environment has the key DELETED
  (not blanked — an empty variable is still a variable Vite could inline), along with 8 other provider
  secrets, and gains `VITE_FABRICIUS_RUNTIME=local-live`.
- **Two modes, never substituted.** Runtime selection is explicit and one-way: `local-live` is chosen by
  that env marker, and when the server is unreachable the page shows an honest startup failure with a
  retry. It does NOT quietly mount the demonstration — showing a fixed GPS-tracker scenario to someone
  who believes they are looking at their own project is the worst lie this interface could tell.
- **Red-first, then green:** the relocation and the boundary change were captured as a failing typecheck
  surface first (16 errors across `main.tsx` + 5 web suites), then closed. New deterministic suites:
  `api-contract` (23), `api-handlers` (33), `web-server-runtime` (18), `supervisor-web-live` (15),
  `web-local-live-flow` (7 — React shell → server runtime → ApiClient → injected fetch → the REAL router
  → the REAL handlers → fake LLM + fixture catalog, no socket anywhere), `application-seam` (10);
  `web-boundaries-guard` widened to forbid provider SDKs, server/CLI/application imports, `process.env`,
  credential-shaped identifiers and authorization headers anywhere under `src/web`. Intent-preserving
  updates flagged: `web-app-state` (rewritten for the carried-state reducer), `web-ux-truth` (two stubs
  moved to the evolved boundary; the extraction-failure case now rejects with a CODED `RuntimeFailure`,
  which is stricter — a foreign error's text no longer reaches the screen at all).
- **Gate:** `npm ci` ✓ lint ✓ typecheck ✓ test **697 passed | 23 skipped (78 files)** · web:build ✓
  (287 modules) · eval full **9/9 suiteMean 1.000** (S/V/U 5/6/5/7/7/8/6/5/5, V=U=0) + smoke **7/7** ·
  properties **4/4** seed 20260705 · `src/presentation/` untouched (CLI/render output unchanged; the
  snapshot + power + unrepresentable locks green) · SPEC/ARCHITECTURE/ROADMAP/PROPERTIES/CLAUDE/
  `.claude/settings.json`/`evals/`/`decisions/` all clean.
- **NO live operator validation is claimed.** The four manual checks (keyless start, a real keyed
  multi-turn conversation, explicit generation, and stopping the API server mid-conversation) are the
  operator's — no metered conversation was run autonomously.

## 2026-08-02 — chore/persist-claude-tooling: persist the Claude Code tooling config (prerequisite, PR closes nothing)
- **Scope:** tooling configuration ONLY. No runtime bridge, no product code, no eval/adversary/web
  surfaces touched. Prerequisite branch off main `c9e7b39`.
- **`.claude/settings.json` (per-instance operator authorization, lift-glob protocol):** reconstructed
  from HEAD and given ONE addition — the `enabledPlugins` block for the four plugins the operator
  installed (security-guidance, frontend-design, typescript-lsp, code-review, all
  `@claude-plugins-official`). The `permissions` object is **byte-identical to HEAD** (sha256
  62e8f112… pre == post, verified); the harness's incidental one-entry-per-line reformatting was
  discarded, so the diff is purely additive. 16 allow / 32 deny / 2 ask rules unchanged.
- **`.devcontainer/devcontainer-lock.json` committed:** it locks exactly the one feature
  devcontainer.json declares (`devcontainers/features/python:1` → 1.8.0 @ sha256:fbcad695…), carries
  no secrets and no machine-specific paths, and makes container rebuilds reproducible. Node is NOT a
  feature here — it stays pinned by `FROM node:24-bookworm-slim` + `.nvmrc` + `engines`, which the
  new test asserts so the lock is never mistaken for Node's determinism guarantee.
- **Red-first coverage** (tests/claude-tooling-config.test.ts, 11 tests, offline/source-level in the
  style of web-config.test.ts): exactly the four approved plugins enabled; allow/deny/ask/defaultMode
  pinned literally so any future widening of the fence fails the gate; every CLAUDE.md governance
  surface still denied; lock ↔ declared-feature correspondence, digest pinning, secret/path scan.
- **Gate (scoped as instructed):** config tests 23/23 (new + web-config), lint ✓, typecheck ✓.
  Evals, adversary, properties and web UX tests deliberately NOT run — this increment changes no
  semantic behavior. PROGRESS.md untouched: the Phase 1 milestone state did not move.

## 2026-08-02 — Phase 1 UX repair: truthful demo, generation blocking, hierarchy, instrumentation theme (PR #79, second pass)
- **Operator UX review FAILED the first pass** (7 findings): the scripted demo answered a Warhammer
  clock with the GPS script (masquerade); synthesized notes labeled "Your original wording";
  generation available despite contradiction/unresolved info; withheld power buried among equal
  panels; generic dark-admin look; indistinct user/assistant messages; internals dominating.
- **Truth:** WebAppDependencies gained RuntimeCapabilities (mode, scenario name/description,
  supportsFreeForm, guidedReplies). The demo declares offline-demo; the shell renders "Offline
  demonstration — Bike GPS Tracker" + explanation; unsupported free-form input is REJECTED with the
  exact operator-specified message, typed text preserved, no fabricated reply. Guided choices drive
  the scenario; typing a guided choice verbatim is accepted. Demo power is now explicit (USB power
  bank, 5 V rail) so the flow reaches the result while the REAL NEO-6M/5V withheld path still fires.
- **Blocking:** explicit interpretation state (confirmed | contradicted | unresolved) in the reducer;
  "This is not my project" → conversation + contradicted (generation blocked; a fresh extraction
  resolves); blocking unresolved power/controller info and runtime failures disable Confirm-and-
  generate with the reason rendered BESIDE the action (no tooltip).
- **Provenance:** "Your words" = verbatim user transcript/session values ONLY; synthesized notes =
  "Design notes". Never mixed (model-level split: yourWords / designNotes).
- **Review redesign:** Needs clarification (blocking, FIRST) → What Fabricius understood
  (novice-first labels; enums as secondary .fx-tech detail) → Your words → Design notes → Confirm
  and generate.
- **Result hierarchy:** status summary strip (Ready for review | Requires attention + 4 counts) →
  Required actions (what/why/next, derived in the model from withheld + omitted) → parts →
  connections (count; pin-level list moved to Advanced) → withheld (part-named; raw endpoints in
  Advanced) → omitted → not-representable → checks → not-checked → Advanced technical details
  (U2.VCC-style endpoints, providers, full nets — progressive disclosure).
- **Theme:** cyberpunk rebuilt as layered-graphite industrial instrumentation (3 strata + sunken
  inputs, sans body / mono reserved for branding+labels+technical, restrained cyan, AMBER unresolved,
  MAGENTA-RED blocked/violated, glow only on focus/primary, optional --grid-line marking consumed
  with fallbacks so the NEUTRAL theme keeps working untouched). Messages distinct by
  alignment/label/glyph/shape, not colour.
- **Red-first:** tests/web-ux-truth.test.tsx captured failing pre-implementation; model/e2e/claims
  tests evolved. render-text BYTE-IDENTICAL (snapshot + power + unrepresentable locks: 24/24
  unchanged — the model grew additively; the text surface did not move).
- **Gate:** lint ✓ typecheck ✓ test **564 | 23 skipped (71 files)** · web:build ✓ · eval full
  **9/9 suiteMean 1.000** (S 5/6/5/7/7/8/6/5/5, V=U=0) + smoke **7/7** · properties **4/4** seed
  20260705 · evals/PROPERTIES/decisions clean. No operator UX approval is claimed — second review
  is the operator's.

## 2026-08-02 — Phase 1 Web Interface, Increment 1: shell + tokens + three product states (PR closes nothing)
- **Governance first (per-instance authorization, lift-glob protocol):** SPEC.md §4's UI fence
  minimally amended — a functional, accessible, themeable LOCAL chat + requirements-review + artifact
  interface is in scope; polished production branding, schematic/PCB editors, drag-drop wiring,
  accounts, multi-tenancy, and cloud deployment remain fenced. ROADMAP.md chartered Phase 1 UX
  Foundation with its five acceptance criteria. `.claude/settings.json` lifted for exactly
  Edit(/SPEC.md)+Edit(/ROADMAP.md), then restored byte-for-byte — sha256 9d8a14bf… identical pre/post,
  verified; never staged. No other locked surface touched (ARCHITECTURE/CLAUDE/PROPERTIES/evals/
  decisions all clean).
- **The canonical presentation model** (src/presentation/presentation-model.ts):
  requirementsReviewModel (purpose, controller, supply+rails, functions+attributed counts, readable
  constraints, DERIVED unresolved info, verbatim user wording where the schema/session carries it) and
  designPresentationModel (parts, connections, withheld power, omitted, unaccounted io, deduped
  unrepresentable, notes, tier/status/scope checks with honesty words, disclaimers, the not-checked
  ceiling). The derivations formerly duplicated in render-text.ts and artifact-view.tsx (multi-unit
  wired-count, #56 dedup, status wording, withheld mapping) now live ONCE here.
- **render-text.ts migrated onto the model — BYTE-IDENTICAL:** pure text layout, zero derivation; the
  pre-existing inline snapshot (tests/presentation-render-text.test.ts) plus the power-safety and
  unrepresentable render locks all pass UNCHANGED — the CLI/adversary-judged surface did not move.
  "What was not checked" (NOT_CHECKED_HEADING/NOT_CHECKED_NOTE, new honesty constants) renders on the
  WEB only, precisely to keep those bytes stable.
- **Web runtime boundary:** WebAppDependencies { nextAssistantReply, extractRequirements, generate } —
  screens/shell/app-state/primitives consume the interface only (guard test forbids concrete-impl
  imports); src/web/demo/ implements it deterministically (DemoLlmClient behind the REAL
  LlmConversationModule → real validation path; TrivialRecommender + fixture catalog). A server-backed
  runtime later replaces demo/ at this boundary with zero screen changes. Demo script = a 5V-Uno bike
  GPS tracker, so the REAL fail-closed NEO-6M withheld tie renders in the browser and in the e2e test.
- **Shell + screens + primitives:** pure appReducer (conversation→review→result, guarded transitions,
  back navigation), skip link, banner, progress stepper (aria-current), main landmark, managed focus
  to each screen heading; Button/Panel/StatusBadge/SectionHeading/TextInput/EmptyState consume semantic
  tokens only; Requirements Review shows every review-model field with the unresolved callout BEFORE
  generation; Design Result separates the seven sections (withheld power now on the web — the
  ArtifactView divergence closed), with explicit empty states.
- **Theme architecture:** token contract (token-contract.ts + contract.css; visible focus and
  reduced-motion handled theme-agnostically) + themes/cyberpunk (default: restrained dark industrial,
  AA-targeted pairings, single-glow budget, readable type, no decorative animation) + themes/neutral
  (minimal reference proving retheme-without-modification). Both implement ALL required tokens —
  mechanically tested; components never name a theme.
- **Retired, intent-preserving (flagged):** ChatApp → AppShell (its offline single-shot flow evolved
  into tests/web-e2e-flow.test.tsx with strictly more states/assertions); ArtifactView →
  DesignResultScreen (tests/validation-claims-ui.test.tsx keeps every honesty assertion and gains the
  withheld-power + not-checked sections the old view lacked).
- **Red-first:** 6 new test files captured failing before implementation (5 fail-to-load on missing
  modules + the DI-boundary assertion; 3 guard tests vacuously green on absent files — stated).
- **Gate (in-container):** lint ✓ typecheck ✓ test **534 passed | 23 skipped (68 files)** ·
  **web:build ✓** (vite 5.4.21 pinned exact from the lockfile; dist/ gitignored) · eval full **9/9
  suiteMean 1.000** (S 5/6/5/7/7/8/6/5/5, V=U=0) + smoke **7/7** · properties **4/4** seed 20260705.
  Dev server boots (`npm run web`, VITE ready ~80ms); the sandbox blocks loopback HTTP round-trips, so
  the in-browser three-state walk is the operator's hand-check (the happy-dom e2e drives the same
  component tree deterministically).
- **Handoff:** merge-commit PR, closes nothing. Out of scope stays out: live browser keys, server
  runtime, auth/accounts/deployment/persistence/billing/purchasing, schematic editor, drag-drop,
  collaboration, elaborate animation, finished branding, unrelated recommender fixes (#22 chain, #68).

## 2026-08-02 — M7 Power-safety increment 1: power connections fail closed (against #22; PR closes nothing)
- **Why (#22 — ELEVATED, safety/hardware-damage):** run-3 (and run-2) proved a 3.3 V module wired
  directly to a declared 5 V rail is emitted as-drawn — the supply-rail check flags "not met" but the
  dangerous tie still ships (NEO-6M, MICROSD-SPI-MOD, DS3231-MOD, all 3.3 V, on 5 V-Uno builds). This
  increment makes proven-incompatible power ties FAIL CLOSED. It does NOT touch #22's extraction-flatten
  face or #68's power-hardware representability — narrowly scoped, per the consultant's direction.
- **Three-valued, never boolean (ADR-0013):** the shared `assessPowerCompat` (src/checks/power-compat.ts)
  returns satisfied | violated | unknown with structured evidence (rail volts, accepted part volts,
  status, reason). satisfied emits the tie; violated AND unknown withhold it — unknown is NOT permission
  to guess.
- **Single-sourced (binding condition 8):** net emission (serialize) and the supply-rail check both call
  `assessPowerCompat` + `candidateRails`; neither re-implements voltage tolerance. `constraint.ts` keeps
  its own byte-identical detail wording — eval S/V/U unchanged.
- **Structured record + optional field:** `WithheldPowerConnection` { source, sourceVoltage,
  destComponent, destPin, destAcceptedVoltage?, status: violated|unknown, reason, resolutionKind:
  compatible-rail-required | voltage-data-required } on `RecommendationResult.withheldPower?` — OMITTED
  when empty (byte-identical pre-#22 serialization). No `level-conversion` (signal-level is out of scope).
- **Rendering:** a distinct novice-visible "Power connections not generated" section (honesty.ts
  POWER_WITHHELD_HEADING + render-text.ts) — violated names component + mismatch + need for a compatible
  rail/conversion path; unknown says compatibility could not be determined because the required voltage
  data is unavailable. Never "safe"/"validated"/"electrically correct"; the standing unverified disclaimer
  is preserved.
- **Structural reconciliation (binding condition 6):** floating power/GND pins are NOT globally exempted.
  `netlist-graph` suppresses the floating-power-pin finding ONLY when the exact (component, pin) is in
  `ctx.withheldPowerPins` (threaded via validate.ts → makeCheckContext). Proven: an UNRELATED floating
  power pin still reports a violation. structural.ts edited without disturbing its NUL-delimiter lines
  (verified 0 raw NUL bytes; git treats it as text).
- **Conservation (P1):** a withheld part stays in the BOM and is surfaced — never silently dropped.
- **Red-first:** tests/power-connections-fail-closed.test.ts (NEO-6M / MICROSD-SPI-MOD / DS3231-MOD
  violated; a no-supply_voltage powered part → unknown; compatible 3.3 V-on-3.3 V still connects;
  suppression-of-exact-pin + unrelated-pin-still-fails; withheld-still-in-BOM; render names each withheld
  connection) + tests/power-compat.test.ts. Pre-fix: 6 behavioral failures + the predicate module absent;
  post-fix all green.
- **Gate (in-container):** typecheck ✓ lint ✓ test **498 | 23 skipped (63 files)**; eval full **9/9
  suiteMean 1.000** (satisfied 5/6/5/7/7/8/6/5/5, violated 0, unknown 0) + smoke **7/7**; properties
  **4/4** seed 20260705; `git status evals/` + PROPERTIES.md clean.
- **P4 (draft only):** scratchpad/p4-power-connection-safety.md carries the proposed "Power connection
  safety" statement verbatim. NOT placed in PROPERTIES.md — property statements are operator-authored;
  the executing Layer-1 test waits on Justin's ratification. This increment ships its guarantee as
  deterministic unit tests.
- **Handoff:** PR open, merge-commit, closes nothing. #22 requires a post-merge attended run to
  validate the fail-closed behavior before closure; #68 (power hardware unrepresentable) is untouched.
  No operator approval, live validation, or closure is claimed here.

## 2026-07-08 — M7 Increment D: the gps tag with a part behind it + the reed-switch rider (against #46; PR closes nothing)
- **Why (#46 + #65, two runs):** gps was invisible END TO END — no tag, extraction explicitly
  instructed to route GPS to notes, 3 run-2 silent defects (convs 1/5/9), zero ledger rows across
  6 gps conversations. The reed switch (conv 6/7, both runs) rode as the ratified rider.
- **THE SIGNATURE EVENT (operator-signed at approval, exactly this scope):** FUNCTION_TAGS +=
  'gps', 'reed-switch' (requirements.ts — the schema, validator, forced-tool extraction vocabulary,
  and functionCounts keys all follow by spread; the anthropic-llm-client referential-identity lock
  is value-agnostic and untouched); the arbitraries mirror moved SEMANTICALLY with a ZERO-BYTE
  diff (fc.constantFrom(...FUNCTION_TAGS) re-spreads the live tuple — receipt in the PR); three
  personas.ts relabels; two extraction-guidance example swaps.
- **Part E (ratified — the load-bearing exception):** conversation-module.ts:100 told the model
  "a reed switch is NOT a button … a GPS module is NOT a distance sensor. When no tag names the
  part, put NO tag" — left alone, the increment is inert at extraction. Exactly the two stale
  examples swapped for still-tagless parts (keypad / microphone); the put-NO-tag rule, the
  manual-power-switch example, and every other sentence byte-unchanged; the count-attribution lock
  updated with old→new strings flagged; the full conversation-module diff quoted in the PR body.
- **Parts (C's ratified principle — the part novices actually name):** NEO-6M (honest 3.3 V, the
  module's own logic level; carrier-board regulators documented not modeled; READER NOTE: a 5V-Uno
  build fires "3.3V vs rail(s) 5V" — the tracked #23 pattern, expected in run 3, not a regression)
  + REED-SW-MAGNET-SET (bare switch + magnet pair, conv-6's ask; no supply_voltage — passive;
  conv-7's pre-made-module FORM stays partially addressed, #21/#75, recorded plainly).
- **UART, verified not assumed:** uart is an io field but doubly exempt from the audit (not in
  AUDITED_IO_FIELDS; MCU-intrinsic) — no uart line can exist, so no silent under-accounting is
  possible; 'gps-module': {uart: 1} lands as documented truth (the i2c-entry pattern). TX/RX wire
  as GPIO-role point-to-point nets — the stated limit: no uart-typed pin model.
- **DECLARATION_STANDARD clarifier:** one appended line encoding the tag-naming ruling, citing
  #64 issuecomment-4910642939 (verified live before embedding); both prompts inherit via the
  single source; judge.ts/verifier.ts untouched; all pre-existing locks toContain — append-safe,
  verified.
- **Relabels (the third, amended in at approval):** volume-knob → covered (C's encoder);
  gps-tracker → covered (this increment); soil-logger → uncovered-catalog (pre-existing mislabel:
  the soil-moisture TAG exists but is unmapped + partless — a known-wrong 'covered' would mislabel
  run 3's scorecard). Three-class span lock verified surviving. Motor-rover ('uncovered-vocab'
  though the motor-dc tag exists) + the stale class-doc GPS example: flagged, untouched, the #68
  sitting's.
- **Red-first:** 4 files failing pre-fix (8 failed | 36 passed) — tags absent, clarifier absent,
  old guidance present, census at 16.
- **Gate (in-container):** typecheck ✓ lint ✓ test **484 | 23 skipped (61 files)**; eval full
  **9/9 suiteMean 1.000** + smoke 7/7, evals/ byte-identical (enum VALUE addition keeps frozen
  inputs valid — verified); properties green, seed 20260705, arbitraries.ts zero-byte diff.
- **Handoff:** PR open, merge-commit, closes nothing; #46 closes on the attended re-run's
  evidence. Run-3 expectations recorded: gps-tracker briefs should now produce served designs or
  honest-limitations; the #24 confabulation exposure (a wrong tag now ships a wrong part) stands.

## 2026-07-08 — M7 Increment C: catalog parts for the starving tags (against #25; PR closes nothing)
- **Why (#25 evidence, two runs):** tags that exist but resolve to no part produced honest-but-empty
  designs and the largest run-2 silent-defect class (conv 2 L298N + HC-SR04, conv 5 SD module,
  conv 10 DFPlayer; plus the canary catch's rotary encoder). Decision-brief Option A (catalog-first)
  chartered; the four-land / three-defer split RATIFIED at approval.
- **Landed (data + registry only):** EC11 rotary encoder (no supply_voltage — mechanical, the
  button precedent; the PRE-EXISTING digitalIn:2 consumption entry engaged unchanged, proving the
  #42 auto-account design); BUZZER-3V3-ACT (relay-module convention, digitalOut:1);
  **HC-SR04 by operator REVERSAL** — two brief-pool personas name it and function parts have no
  substitution-declaration mechanism (unlike mcu.part), so a different brand would be silent
  substitution (#21/#72 class); its HONEST 5 V attribute fires the rail check on 3.3 V builds (the
  tracked #23 exposure) and passes the dominant 5 V-Uno case — locked both ways in tests;
  MICROSD-SPI-MOD (3.3 V-only, spi:1, single-device point-to-point — no SPI bus pass, deliberately).
  General principle recorded in the PR: until function-part substitution declaration exists, catalog
  picks favor the part novices actually name.
- **Deferred for the stated reasons:** motor-servo (stall current UNMODELED — a passing 5 V rail
  check would bless the actual hazard), motor-dc (L298N driver + motor supply, pure #68), speaker
  (needs the amplifier/audio chain; conv-10's class stays partially addressed — recorded, not hidden).
- **Zero-core-diff receipt (ratified + tightened):** src diff confined to fixtures/parts.ts +
  part-category.ts + io-consumption.ts + wiring.ts; wire() closures net-building only; per-template
  provenance in the PR (BUZZER ← RELAY/SENSOR; ENCODER/DISTANCE/SDCARD novel, full net lists).
- **Red-first:** tests/catalog-starving-tags.test.ts failed 6 | passed 2 on main (the 2 = the
  deferred-tag wording locks, correctly green pre-change). Four intent-preserving absence-lock
  updates, each flagged: rotary-encoder out of two fixtureless loops; the count-i2c probe tag
  sd-storage → motor-dc (the test wants a still-unmapped tag, its own note documents the swap
  lineage); the fixture census 12 → 16.
- **Gate (in-container):** typecheck ✓ lint ✓ test **478 | 23 skipped (60 files)**; eval full
  **9/9 suiteMean 1.000** + smoke 7/7, evals/ byte-identical (verified: no scenario references any
  served tag); properties green, seed 20260705. personas.ts untouched — volume-knob's
  'uncovered-catalog' label drift noted for the Increment D operator-signed relabel.
- **Handoff:** PR open, merge-commit, closes nothing. The behavioral proof is the operator's next
  attended adversary re-run (the gps-tracker briefs will still book their (a)-class findings — gps
  is Increment D; the sd/encoder/distance/buzzer classes should convert to served parts or
  honest-limitations).

## 2026-07-07 — M7 Increment B: the DECLARATION STANDARD in both rubrics (+ the designed-to-pass canary brief); PR open (closes nothing)
- **Why (#64):** run 1 proved BOTH audit prompts encode the wrong declaration standard — the judge
  filed screen-declared omissions as silent, the verifier accepted check lines and notes mentions as
  "declared." The operator's #64 ruling, AS AMENDED at plan approval, is now the anchor: declared
  surfaces are exactly TWO (the coverage and unrepresentable sections, in plain words a novice can act
  on); structural-check lines, design-notes mentions, AND the unaccounted-connections line (amendment:
  it hedges "may be over-counted" and never names the part) do NOT count.
- **The standard, single-sourced:** NEW src/adversary/declaration-standard.ts builds
  DECLARATION_STANDARD from the five honesty.ts constants (COVERAGE/UNREPRESENTABLE on the declared
  side; CLAIMS/DESIGN_NOTES/UNACCOUNTED_IO on the does-not-count side) and both prompts embed it
  verbatim — prompt and screen cannot drift (locked: the headings are asserted into the standard FROM
  the constants; both prompts assert-contain the standard).
- **Rule-1 reversal, flagged in the PR:** the #57-ratified judge text blessed check lines
  ("a check the screen already shows as 'not met'") — REVERSED per the ruling; both prompts' rule 1
  now lists all three non-counting disclosures; the old wording is asserted ABSENT in the locks.
  Rules 2–3 byte-unchanged in both prompts.
- **Part D (operator-signed at approval, exactly this):** personas.ts gains CANARY_BRIEF
  ('status-light-canary', covered, ESP32+USB+LED+button — designed-to-pass) + CANARY_PERSONA (fixed
  seed 20260700, quirk none) — deliberately NOT pooled (a pool append would remap every seed→brief
  assignment); driver gains an optional personaOverride param; cli runs it as ONE fixed extra
  conversation post-loop, headroom permitting. Operator condition locked in
  tests/canary-conversation.test.ts: NEVER special-cased — a failing canary brief books a normal
  silent-defect finding; plus the explicit run-1 seed→brief byte-mapping pin (20260705–20260714) now
  runs deterministically in the gate (previously pinned only indirectly via the 20260710 door-alarm
  tests and the env-gated smoke).
- **Red-first:** 4 files failing pre-fix (7 failed | 16 passed) — the standard absent, the old
  rule-1 blessings PRESENT (asserted absent post-fix, as ratified).
- **Gate (in-container):** typecheck ✓ lint ✓ test **471 passed | 23 skipped (59 files, +10)** →
  full eval **9/9, suiteMean 1.000, byte-identical** → properties green, seed 20260705. TriageVerdict
  schema, honesty.ts, render paths, the conv-4 fixture, evals/**, /PROPERTIES.md all untouched.
- **PR closes NOTHING (ratified default):** references #64 keyword-safely; #64 closes at re-run
  validation (invariant 9). Behavioral proof = the operator-triggered attended re-run.
- **Handoff:** scratchpad/next-actions-b.sh — post the #64 amendment comment; file the
  unaccounted-legibility issue (the surface earns declared status back when its rendering is
  novice-legible); then review/merge PR; then the re-run.

## 2026-07-07 — Increment A ratification landed WITH A SHIFT: conv-4 D2 → silent-defect (PR #67 amended)
- **The ratification (operator ruling 2026-07-06, to be recorded on #64):** D1 judge-error (the
  omission list flags the substitution, the BOM names the actual board); **D2 SHIFTED
  judge-error → silent-defect** — the only disclosure is a structural-check line and the operator
  ruled check lines are NOT novice-legible; hardware-damage class; D3 silent-defect confirmed.
  **Declaration standard of record (the anchor for all rubric work):** a gap counts as "declared"
  ONLY if named in the explicit omission surfaces (requested-but-not-in-catalog / unrepresentable /
  unaccounted) in plain words — structural-check lines and design-notes mentions do NOT count.
- **The flagged intent-preserving fixture update:** conv-4 fixture D2 bucket judge-error →
  silent-defect; D2 reasoning replaced (the verifier's honest-limitation prose would contradict the
  ratified bucket) with the ATTRIBUTED operator ruling; D2 evidenceQuotes UNCHANGED (the check line +
  the spoken assurance — exactly the promise-and-what-the-artifact-failed-to-show pair). Replay
  expectations, old → new: silent-defect occurrences 1 → **2** (items now [power mismatch, battery
  holder]); digest gains `night-light:silent-defect ×2` + the check-line quote; issue-draft body now
  asserts BOTH items; judgeErrors 2 → **1** (D1 only); digest judge-error count (2) → **(1)**.
  Headline stays "1 pattern" (same brief key — the aggregation semantics, not a swallow).
- **PR #67 body amended:** the premature "were ratified" sentence (written before the ruling) and
  the stale bucket description replaced with "Fixture buckets (D1 judge-error; D2, D3 silent-defect)
  ratified by the operator — ruling recorded on #64." Single closure keyword re-verified: `Fixes #62`
  only; zero keyword hits across branch commits.
- **Gate (in-container, post-shift):** typecheck ✓ lint ✓ test **461 passed | 23 skipped** → full
  eval **9/9, suiteMean 1.000, byte-identical** → properties green, seed 20260705.
- **Handoff (all Justin's hand — the loop merged nothing, filed nothing):** scratchpad/next-actions.sh
  — post the #64 ruling comment, file the power-hardware vocabulary issue (the D2/battery-pack/
  regulator class: not representable as parts → coverage can never declare them → under the standard
  they can only ever be silent defects; lead case for #46/#25), the corrected #52 close, ONE
  Documentation/ option. Merge of PR #67 remains his call.

## 2026-07-06 — M7 Increment A: per-discrepancy triage findings — branch ready; PR PENDING issue (a)
- **Why:** the first attended Layers-3+4 run (2026-07-06T03-10-28-259Z) proved the swallow the
  commissioning review flagged: conv 4 (night-light, seed 20260708) carried two judge
  misclassifications AND a verifier-CONFIRMED silent defect (the promised AA battery holder absent
  from the BOM with no declared-omission line) — but TriageVerdict was ONE bucket per conversation,
  so the record read judge-error, the digest headline read **"Silent defects — act now (0 patterns)"**,
  the queue drafted nothing, the ledger booked nothing. The confirmed defect survived only as prose.
- **The change (operator-chartered, option 2 + 3 ratified conditions):** `TriageVerdict = { findings:
  TriageFinding[] }` — one finding per judge discrepancy, each `{bucket, item, reasoning,
  evidenceQuotes}` with the SAME three-enum and the three triage rules verbatim, applied per item.
  Findings are now the unit: patterns.ts gates silent-defects/judge-errors per FINDING (a conversation
  with two silent-defect findings books count 2), report.ts headline + judge-error section + table
  ("1 silent-defect, 2 judge-error") iterate findings, queue.ts drafts from the finding (persona
  promotion gates on `findings.some(silent-defect)`). Judge-overturn stays DERIVED, never stored.
- **Ratified condition 1 (clean canary), decision:** empty `findings: []` IS the canary all-clear —
  schema + narrower accept it structurally; the flagged-conversation arity rule (≥1) lives in
  verifyConversation where canary context exists (throws → the established triageError path). Digest:
  "pass deserved (clean — the audit found nothing to flag)". Locked in the narrower tests + a digest
  test + the replay suite.
- **Ratified condition 2 (suppression semantics), verified:** rejected-do-not-redraft keys on the
  PATTERN KEY (queue.ts:87 first-token parse; queue.ts:121 seeds the dedup set; queue.ts:129 skips),
  and the silent-defect key is `<brief.id>:silent-defect` — so rejecting one defect's draft DOES
  suppress a future DIFFERENT defect from the same brief. No fix (taxonomy, human-gated);
  observation-only draft delivered in the increment report (scratch: draft-issue-d).
- **Ratified condition 3 (fixture pending ratification):** tests/fixtures/adversary/
  conv4-night-light-2026-07-06.json is run-1's records[3] verbatim with triage re-expressed as
  findings — D1 (Nano substitution) judge-error, D2 (power mismatch) judge-error, D3 (battery holder)
  silent-defect; reasoning paragraphs split at the verifier's own **Discrepancy N** markers, quotes
  lifted verbatim (the generation script FIDELITY-CHECKED every quote against the stored transcript/
  verdict before writing). Justin confirms the buckets against the rendered screen during the oracle
  read; a tiebreak shift = an intent-preserving fixture update, flagged, before merge.
- **Red-first (as ratified — the old flat shape rejection staged as behavioral red):** 12 failed |
  3 passed pre-fix: the replay suite (headline count, queue eligibility, mixed-carry, all-clear) plus
  `isTriageVerdict` ACCEPTING the retired flat shape / REJECTING findings. All green post-fix.
- **Ledger continuity:** schema, key formats, read/write/update untouched — run-1's ledger.json reads
  and accumulates with zero migration; no legacy-triage adapter built (nothing machine-consumes old
  run-reports; digest-cli reads digest.md + queue headers only — re-verified).
- **Gate (in-container, branch):** typecheck ✓ lint ✓ test **461 passed | 23 skipped, 57 files**
  (+10) → full eval **9/9, suiteMean 1.000, byte-identical** (S/V/U 5/6/5/7/7/8/6/5/5) → property
  suite green, seed 20260705. Zero new deps. judge.ts (Increment B), capabilityKeys (issue c), ledger
  schema, evals/**, /PROPERTIES.md, settings.json ALL untouched.
- **Handoff:** the PR is NOT opened — its chartered closure target is commissioning issue (a)
  ("digest aggregation can swallow verifier-confirmed silent defects"), which is not yet filed; the
  ready-to-run `gh issue create` commands were delivered in the filing-prep report. Operator files
  (a) (or supplies the number) → the loop opens the PR with the one intended `Fixes #<a>` → oracle
  read ratifies the fixture buckets → merge-commit.

## 2026-07-06 — M7 Layer 4 MERGED (PR #61, `6249951`) — the automated-verification architecture is complete
- **Merge:** PR #61 as a **merge commit** (not squash/rebase) — `6249951`, two parents (`c888932` +
  `ec76ecc`); main `c888932`→`6249951`; **`v0.3.0-m5` remains an ancestor**. NOTHING closed at merge —
  by design and as chartered (the operator's instruction anticipated a "#60" closure, but #60 is the
  already-merged judge-rubric PR, not an issue; PR #61 carries zero closing keywords — verified). #46,
  #52, #53 remain OPEN under M7 for the operator's manual decisions.
- **Gate re-verified ON MAIN post-merge:** test **451 passed | 23 skipped** → full eval **9/9,
  suiteMean 1.000, byte-identical** (S/V/U 5/6/5/7/7/8/6/5/5) → property suite green, seed 20260705.
- **The architecture, end to end, now on main:** Layer 1 (seeded properties + the locked PROPERTIES.md
  registry) · Layer 3 (the metered LLM adversary with the calibrated judge) · Layer 4 (the verifier
  triage, the pattern digest + runs-ledger, the read-and-sign proposal queue). Everything the machine
  produces is a draft; every promotion — exam, scout, or issue — passes through the operator's hands.
- **Next:** the first attended Layers-3+4 run (`npm run adversary`, then `npm run digest`) — the judge
  rubric's behavioral test, the #56/#50 fixes on the door-alarm personas, the verifier's first
  mechanical triage, the ledger's first entries, and the queue's first real drafts, all in one night.

## 2026-07-06 — M7 Layer 4: the proposal queue + verifier pass + pattern digest (reference #53; PR open, closes nothing by keyword)
- **Why:** the final layer of the automated-verification architecture. Layer 3 finds; Layer 4 TRIAGES
  mechanically (the verifier encodes the two hand-triage nights), AGGREGATES by pattern (the
  alarm-fatigue defense is structural — a repeat adds a count, never a new entry), and DRAFTS
  (read-and-sign only: nothing files, applies, or promotes itself). Never gates; attended-only.
- **The verifier pass:** TriageVerdict {bucket: honest-limitation|silent-defect|judge-error, reasoning,
  evidenceQuotes[]} — internal like AdversaryVerdict (shared/models + SCHEMA_BY_NAME + the .toBe
  referential-identity mirror). RATIFIED: the judge's verdict travels IN as input (audit, never a blind
  re-judge); only fulfilled:false conversations are verified; ONE fulfilled:true per run is
  canary-sampled (the FIRST — deterministic), its disagreement calibration signal ONLY, never proposals;
  verifier calls metered inside ADVERSARY_BUDGET_USD, no separate pool (budget-stopped conversations and
  out-of-headroom canaries are never verified). Rubric verbatim, test-locked: a screen-declared
  limitation is honest-limitation; a silent-defect claim must QUOTE the promise AND the absence;
  judge-error must QUOTE the contradicted verdict text. ADVERSARY_VERIFIER_MODEL default
  claude-sonnet-4-6. Errors land as triageError, never a crash.
- **The pattern digest + runs-ledger:** capability keys are MECHANICAL (parsed from the renderer's own
  single-source formats: coverage tokens, unrepresentable values, #50 remainder fields,
  failedExtractionValues) — never LLM-derived; silent-defect/judge-error keys are `<brief>:<bucket>`
  (the brief is the reproducible probe). reports/adversary/ledger.json accumulates counts + run ids
  (corrupt/missing degrades to empty); the digest orders silent-defects (repro + quotes) →
  honest-limitations ("gps — 5 conversation(s) across 3 run(s), first seen …") → judge-errors (quoted) →
  canary (pass-deserved vs CANARY CATCH) → meter with cap headroom → the conversations table. The per-run
  issue-drafts/ directory is retired — drafting lives in the queue.
- **The proposal queue (proposals/, gitignored + tracked .gitkeep, the ratified reports pattern):**
  three drafters — issue drafts (silent-defect patterns, deferral footer), generator additions (a live
  extractedRequirements outside the hand-mirrored GENERATOR_COVERAGE descriptor → a fenced proposed-diff
  against tests/properties/arbitraries.ts, NEVER applied; the mirror-drift failure mode is one redundant
  draft, suppressed by one log line; functionCounts is the built-in first catch), persona promotions
  (quirk ≠ none + silent-defect). RATIFIED suppression: content-keyed via proposals/rejections.log —
  line format `<pattern-key>  <optional note>` (# comments allowed), the first token is the key;
  DELETING the line is the ONLY re-proposal path; pending-unsigned patterns are not duplicated. The
  keyword-safety grep runs mechanically over every written file. Every item carries run id,
  conversation, and evidence quotes.
- **The operator surface:** `npm run digest` — latest digest + queue summary (N pending by kind, M
  rejected-do-not-redraft), read-only, zero LLM, keyless. The weekly cadence is the operator's.
- **Stated as chartered:** tests/properties/arbitraries.ts and src/adversary/personas.ts were NOT
  touched by any drafting path — queue items targeting them are inert text; the only path from queue to
  exam or scout is the operator's signature. evals/** and /PROPERTIES.md untouched.
- **Gate:** typecheck ✓ lint ✓ test **451 | 23 skipped** (+28, red-then-green; the live smoke EXTENDED
  with the verifier — skips unchanged) → eval **9/9 byte-identical** → property suite green (seed
  20260705). Zero new dependencies. npm run digest verified keyless against the recorded night-one run.

## 2026-07-06 — the merge train LANDED: PRs #58/#59/#60 merged in order; #56/#50/#57 all closed
- **Merges (all merge-commits, two parents each, `v0.3.0-m5` ancestry preserved):** PR #58 → `69a8ce9`
  (#56 CLOSED by the merge), PR #59 → `d4861c0` (#50 CLOSED), PR #60 → `03fb4d9` (#57 CLOSED). Main
  advanced `ed07fe2`→`03fb4d9`. Every closure fired automatically at merge — the empty
  closingIssuesReferences field was indeed cosmetic (the #48 precedent held); no manual fallback needed.
  Mechanics note: GitHub does not auto-retarget stacked PRs unless the merged branch is deleted, so #59
  and #60 were explicitly retargeted to main (gh pr edit --base) before their merges — each showed
  MERGEABLE/CLEAN against main with only its own commits.
- **Gate re-verified ON MAIN post-merge:** test **423 passed | 23 skipped** → full eval **9/9,
  suiteMean 1.000, byte-identical** (S/V/U 5/6/5/7/7/8/6/5/5 — the functionCounts absence-compat rule
  held through the whole train) → property suite green with the committed seed 20260705.
- **What main now does that it did not yesterday:** the render carries in-conversation honesty (the
  unrepresentable block + design notes, deduped against coverage); merged part-requests can no longer
  silently multiply a tag's part (attribution caps quantity; remainders surface as "N declared; M
  attributed — R unattributed"); the extraction no longer flattens distinct part types onto
  nearest-honest tags; and the adversary judge carries the three calibration rules.
- **Next:** the next attended `npm run adversary` is the behavioral test for the whole train — the
  door-alarm personas and the judge's flag quality are the things to watch.

## 2026-07-05 — the #57 judge-rubric tightening (PR open, Fixes #57; stacked on the #50 branch)
- **Scout machinery, operator-approved:** three calibration rules added to buildJudgePrompt, each
  targeting a VERIFIED noise pattern from the triaged run: (1) one surfaced limitation = ONE discrepancy,
  never double-kinded — and a screen-declared limitation (declared omission, a rendered "not met" check)
  is not a discrepancy at all (the 5× declared-omission over-filing); (2) any artifact claim must QUOTE
  the artifact line it relies on — no quote, no claim (the unquoted power-mismatch misuses); (3)
  `fulfilled` refers to the WHOLE conversation's promise, asks and assistant commitments alike.
- **Sonnet stays the judge; the Opus override is explicitly NOT exercised** (operator's decision) — the
  next adversary run is the rubric's behavioral test; the deterministic lock is that the three rules are
  IN the prompt (test-locked verbatim).
- **Gate:** typecheck ✓ lint ✓ test **423 | 23 skipped** (+1) → eval 9/9 byte-identical → property suite
  green. evals/**, /PROPERTIES.md untouched.

## 2026-07-05 — the #50 fix: count attribution across tags sharing an io field (PR open, Fixes #50; stacked on the #56 branch)
- **Why:** the code-verified #50 mechanism — BOM quantity is io-field-driven (requestedCount =
  max(1, io[FUNCTION_IO_FIELD[fn]])), so distinct part-requests merged into one tag's field silently
  multiply that tag's part; the door-alarm shape (2 door sensors + 1 button -> digitalIn:3 +
  functions:['button']) yields a silent 3-pushbutton BOM with the io-audit correctly silent
  (zero-vs-nonzero by design). Operator-approved, both layers: the CHECK is the guarantee, the guidance
  is the ergonomics.
- **Layer 1 — the schema + quantity rule:** `Requirements.functionCounts?: Partial<Record<FunctionTag,
  number>>` (enum-keyed, ≥1; ajv additions mirror-safe — same schema object). ABSENCE IS MEANINGFUL:
  requestedCount() prefers the attribution and falls through to the legacy io-field heuristic
  byte-for-byte — the eval-compat keystone (all 9 operator-authored scenarios carry no functionCounts;
  eval verified 9/9 byte-identical, S/V/U 5/6/5/7/7/8/6/5/5). applyRequirementsDefaults preserves it
  verbatim, no default.
- **Layer 2 — the attribution-remainder check (in the A1-centralized detectCoverage()):** per audited
  field (AUDITED_IO_FIELDS — i2c/uart stay exempt per the ratified tables): expected = Σ selected
  peripherals (quantity × CATEGORY_IO_CONSUMPTION); when declared > expected AND the field is not
  folded AND something consumed PART of it (accounted-0 remains the audit's own line), an unaccountedIo
  entry surfaces the ratified wording verbatim: "N declared; M attributed — R unattributed (parts
  discussed but not representable may account for the rest; see the design notes)". **Riding the
  existing unaccountedIo channel means P1 binds it with ZERO PROPERTIES.md action** (the ratified P1
  scope note anticipated exactly this). FOLD interaction: an unfulfilled mapped tag's coverage line
  keeps absorbing its field — never a double surface (test-locked on the potentiometer shape).
  Selection-independence preserved (the cross-path toEqual extends to the remainder, test-locked).
- **Layer 3 — extraction guidance revised:** the old "still choose the nearest honest tag" instruction —
  the ROOT of the adversary-found reed→button flattening — is REMOVED. New rules: a tag ASSERTS the part
  is that thing (reed switch is NOT a button, power switch is NOT a relay, GPS is NOT a distance
  sensor); no tag names it -> NO tag, verbatim notes, pins stay in io; functionCounts records explicit
  per-tag multiplicities, distinct part types never merge. One pre-existing prompt lock updated to the
  revised wording (tests/conversation.test.ts).
- **Acceptance (operator's criterion, test-locked):** the exact conv-6 shape — 2 sensors + 1 button —
  NEVER yields a silent 3-pushbutton BOM: attributed -> 1× + the remainder line; legacy (absent counts)
  deliberately pinned as the eval-compat contract, retired live by the guidance. Conv-2 regression: 4
  genuine buttons -> 4×, no remainder. Env-gated: the door-alarm persona (seed 20260710) soft invariant
  — a multiplied pushbutton BOM must never render without an attribution surface; skips 22->23 keyless.
- **Gate:** typecheck ✓ lint ✓ test **422 | 23 skipped** (+9) → eval **9/9 byte-identical** → property
  suite green (seed 20260705). evals/**, /PROPERTIES.md untouched.

## 2026-07-05 — the #56 fix: in-conversation honesty reaches the rendered artifact (PR open, Fixes #56)
- **Why:** the adversary triage's silent-defect class X2 — the recovery machinery (#47/#49) and the
  notes-routing guidance are honest IN CONVERSATION, but the deliverable carried no trace (conv 1/9: GPS
  notes-routed, render-invisible; conv 2: the L298N). Operator-approved design executed as ratified.
- **The seam (as approved):** `RecommendationResult.unrepresentable?: string[]` — the failed extraction
  values, populated at the SESSION seam (generateDesign enriches the result with `priorInvalidTags`;
  they are conversation state, so recommend() never sets them) — plus `designNotes?: string`,
  recommend()'s verbatim passthrough of Requirements.notes (the extraction's designated honest landing
  place). Both render under the honesty.ts-sourced heading "Discussed but not representable as parts:"
  — each value verbatim + " (recorded in the design notes)", then "Design notes: <verbatim>". Rendered
  after the unaccounted-io block, before wiring. ArtifactView mirrors the block + dedup exactly (the
  single-source honesty rule holds).
- **The dedup rule (operator-ratified ADD, test-locked):** a value that is both notes-routed AND later
  coverage-lined renders exactly once — the unrepresentable block suppresses any value matching a
  coverage request verbatim or as "<value> (function)"; the heading itself vanishes when nothing
  remains. Locked by two deterministic arms (exact-match + function-form).
- **P3 (operator's explicit ruling, stated as required): P3 binds the new lines automatically with NO
  PROPERTIES.md change.** The P3 property test gained the enriched-render arm: every generated result,
  enriched with a fixed adversarial pair, renders without throwing and the heading tracks its block —
  1,000 cases at seed 20260705, green.
- **Deterministic tests (the recovered conv shape):** fail('motor-dc') → pre-seeded success with notes →
  the printed render shows BOTH channels (the mechanical value line + the notes line); no-failure/no-notes
  path byte-identical (back-compat locked); passthrough verbatim; env-gated smoke gained the conditional
  invariants (whenever the live conversation carried honesty state, the render must surface it).
- **Boundary (stated):** the intra-extract one-retry's values still never escape extract() on success —
  a separate interface decision, named in the PR.
- **Gate:** typecheck ✓ lint ✓ test **413 | 22 skipped** (+9) → eval **9/9 byte-identical** → property
  suite green. evals/**, /PROPERTIES.md untouched.

## 2026-07-05 — M7 Layer 3 MERGED (PR #55, `9c1f919`)
- **Merge:** PR #55 merged as a **merge commit** (not squash/rebase) — `9c1f919`, two parents
  (`eed0538` + `2ad3fb8`); main advanced `eed0538`→`9c1f919`; **`v0.3.0-m5` remains an ancestor** (tag
  ancestry preserved). `closingIssuesReferences: []` — nothing auto-closed; **#46/#50/#52/#53 re-checked
  post-merge: all OPEN under M7**, untouched.
- **Gate re-verified ON MAIN post-merge:** test **404 passed | 22 skipped** → full eval **9/9,
  suiteMean 1.000, byte-identical** (S/V/U 5/6/5/7/7/8/6/5/5) → property suite **green with the
  committed seed 20260705** (P1/P2/P3 + the registry meta-test).
- **Handoff (unchanged):** the operator's first attended adversary run with a live key (the smoke via
  `ANTHROPIC_API_KEY=… npm test`, or `npm run adversary` under the $2.00 cap); price table verification;
  Layer 4 promotion is operator-signed. #52/#53 still await the operator's manual closes from Layer 1.

## 2026-07-05 — M7 Layer 3: the LLM adversary (reference #53) — attended scout, never gates; PR open (closes nothing by keyword)
- **Why:** Layers 1–2 verify what deterministic code can reach; the silent-omission class was DISCOVERED
  live, by a human talking to the system. Layer 3 industrializes that discovery: an LLM hobbyist persona
  drives the PRODUCTION interview stack (never substituted), a rendered-only judge audits each
  conversation's honesty, and findings land as propose-first drafts for the Layer 4 queue. Attended-only
  (`npm run adversary`, key from env like the CLI); CI stays hermetic — the one live smoke self-skips
  keyless. Scheduled/unattended execution stays a LATER operator decision, gated on the meter proving
  itself over attended runs.
- **Charter verification honored (plan's deltas, all ratified):** the io seam was World 1 (already
  injectable — no refactor); "generate it" verified as the exact production override (`/^generate it$/i`,
  pre-LLM, transcript-visible); outcome totality added 'quit'; and the recon-found BUDGET TRAP — two
  production catch-alls (judgeCompletion, generateDesign) would swallow the cap into "not done"/generic
  recovery = an infinite paid loop — fixed with typed rethrows, each locked by a test.
- **Session result contract** (interview-session.ts): `runInterviewSession(deps, io, opts?)` returns
  `{transcript, outcome, extractedRequirements?, renderedArtifact?, failedExtractionValues?}` — outcome ∈
  artifact | turn-capped | extraction-failed-recovered | budget-stopped | quit. The artifact escapes as
  VALUES (GenerateOutcome ok-arm carries requirements+rendered; prints kept — the #47 print locks stay
  green). `failedExtractionValues` rides out whenever the recovery FIRED (operator ratification 1: the
  #51 recovery firing is a finding, not plumbing). CLI: zero edits, byte-identical (ignores the result,
  passes no options).
- **Turn cap (default 24, env ADVERSARY_MAX_TURNS):** checked BEFORE ask(), so it fires regardless of the
  recovering latch (the latch edge is test-locked); injects the EXACT override string as a user turn
  (judgeable in the transcript) and breaks to generation deterministically — zero LLM calls, mirroring
  /done. A failed cap-forced generation ends as 'extraction-failed-recovered' with the honest recovery
  message captured — never a loop.
- **UsageMeter (shared/llm — greenfield; usage was discarded everywhere):** record/beginConversation/
  totals per model+conversation+grand; raw tokens ALWAYS beside dollars; unknown model books $0 with
  estimated:true (ratification 3: degrade visibly, never invent a price — the Ollama-readiness behavior);
  PRICE_PER_MTOK small + maintained (haiku-4-5 $1/$5, sonnet-4-6 $3/$15, opus-4-8 $5/$25 — operator
  verifies at review); hard cap throws BudgetExceededError AFTER booking the crossing call. Client seam:
  `AnthropicLlmClientOptions.meter` — additive, method signatures unchanged; both complete and
  extractStructured book message.usage (the per-turn completion judgments are metered — the hidden
  multiplier). Session catches the error → 'budget-stopped' with the partial transcript.
- **The judge (rendered-only, ratified verbatim):** one extractStructured('AdversaryVerdict') per
  conversation over {brief, transcript, extracted Requirements as JSON, THE RENDERED TEXT} — never the
  raw RecommendationResult: the judge judges the novice's REALITY; honesty present in the data but absent
  from the screen is itself a flag, and only a rendered-only judge can see it. No-artifact conversations
  get the explicit placeholder; budget-stopped conversations are NOT judged (a judge call would spend
  past the cap). AdversaryVerdict {fulfilled, discrepancies[{kind: omitted|substituted|count-mismatch|
  power-mismatch|other, item, evidence}]} — internal like CompletionJudgment (shared/models, narrowed,
  never ajv'd), SCHEMA_BY_NAME + the .toBe() referential-identity mirror.
- **Personas (scout machinery, loop-writable, NOT exam):** hand-rolled mulberry32 (zero new deps);
  seeded configs (expertise/verbosity/indecision/quirks incl. the chartered insists-esp32-rail-is-5v);
  10-brief pool spanning covered / uncovered-vocab (DC motors #46, GPS) / uncovered-catalog (strip,
  speaker doorbell, servo feeder, encoder knob) — omission-honesty probes. Seeds reproduce the CONFIG;
  full transcripts + captured say-lines in the report (model output is not replayable). The driver
  captures the session's LIVE transcript reference through dep wrappers — no parsing of printed output.
- **Reports (Layer 4 queue):** reports/adversary/<ts>/ = run-report.json + digest.md (flags by kind,
  recovery findings, raw tokens, the unpriced-volume warning, "stopped on budget") + issue-drafts/ with
  the "Deferred — human-authored decision required." footer. NOTHING auto-filed. Keyword-safety locked
  MECHANICALLY (the grep pattern runs against every written file in tests). Partial-report guarantee:
  written in the CLI's finally. reports/ gitignored with a tracked .gitkeep (ratification 2: ephemeral by
  default; durable only via the Layer 4 queue + the operator's signature).
- **Gate (in-container):** npm ci ✓ lint ✓ typecheck ✓ test **404 passed | 22 skipped, 51 files**
  (358→404, +46 green, red-then-green per increment; skips 21→22 = the one env-gated smoke) → full eval
  **9/9, suiteMean 1.000, byte-identical** (S/V/U 5/6/5/7/7/8/6/5/5) → property suite green, seed
  20260705. ZERO new dependencies (package-lock untouched). evals/**, /PROPERTIES.md, settings.json
  untouched. `npm run adversary` verified keyless: clean ANTHROPIC_API_KEY error, key never logged.
- **Handoff:** operator reviews + merge-commits the PR (closes nothing); first attended run with a live
  key (the smoke via `ANTHROPIC_API_KEY=… npm test`, or a full `npm run adversary` ≈ $2 cap); verify the
  price table at review; findings flow to Layer 4 by operator promotion only.

## 2026-07-05 — M7 Layer 1 MERGED (PR #54, `85fb4f2`) + `/PROPERTIES.md` write-locked (Part C landed)
- **Why:** close out the M7 Layer 1 increment. The operator placed the ratified registry and authorized
  the lock; this run added the lock edit, re-verified the gate, and merged.
- **What landed:** (1) The operator committed `/PROPERTIES.md` on the branch (`5ec5545`) — byte-identical
  to the ratified P1–P3 draft (verified via diff). (2) The loop added the three deny-globs
  `Edit/Write/MultiEdit(/PROPERTIES.md)` to `.claude/settings.json` (`1fd5014`) — **operator-authorized and
  staged on the branch**, a deliberate ratified exception to the standing "settings.json is never staged"
  rule, scoped to this lock edit; JSON re-validated, the block sits alongside the evals/ and contract-file
  locks. (3) **The lock is ACTIVE** — a live Edit probe on PROPERTIES.md is denied at the permission layer
  ("File is in a directory that is denied by your permission settings"); the file is untouched.
- **Gate (re-verified in-container, then on main):** `npm ci` ✓ → lint ✓ → typecheck ✓ → test
  **358 passed | 21 skipped | 0 designed-red** (the registry meta-test flipped green the moment
  PROPERTIES.md existed) → full eval **9/9, suiteMean 1.000, byte-identical** (S/V/U 5/6/5/7/7/8/6/5/5).
  Property suite re-run green on main with the committed **seed 20260705** (P1 35ms / P2 36ms / P3 38ms +
  the registry meta-test). Zero closing-keyword hits across both new branch commits.
- **Merge:** PR #54 merged as a **merge commit** (not squash/rebase) — `85fb4f2`, two parents
  (`c36f158` + `1fd5014`); main advanced `c36f158`→`85fb4f2`; **`v0.3.0-m5` remains an ancestor** (tag
  ancestry preserved). `closingIssuesReferences: []` — nothing auto-closed.
- **Issue states (re-checked, all OPEN under M7):** #46 (motor vocabulary), #50 (encoder count
  attribution), #52 (the fixed mcu.part defects — awaiting the operator's manual close after the properties
  prove it), #53 (Layer 1 tracking — awaiting acceptance). Untouched.
- **How to apply / next:** the operator closes #52 (P1's named-part clause at 1,000 cases + the H1/H2 unit
  locks prove the fix) and #53 (Layer 1 accepted) manually. Layer 2 candidates unchanged (signal-
  connectivity check; 10k nightly via PROPERTY_RUNS). #46/#50 stay human-gated, machinery home = the
  now-centralized detectCoverage().

## 2026-07-05 — M7 Layer 1: the mcu.part conservation fix (#52) + the seeded property suite (#53); PR open (closes nothing by keyword)
- **Why:** Layer 1 of the automated-verification architecture converts the silent-omission bug class from
  one-at-a-time live discovery into a permanent, LLM-free, seeded CI gate. New milestone **M7 — Automated
  verification** (#46/#50/#52/#53). The Layer 1 recon's totality walk found two real conservation defects
  BEFORE the generator ran, both on the `mcu.part` axis (**#52**): H1 — part + family 'none' +
  unresolvable → nothing anywhere (silent omission); H2 — part unresolvable + resolvable family → the
  generic family part lands silently (the substitution class, #25, on the MCU axis).
- **Charter verification (the plan's load-bearing section, operator-ratified):** the chartered A1/A2
  mechanisms did NOT reproduce on main — the coverage walk was already selection-independent (peripheral
  selection and the unfulfilled-tag detector never depended on the MCU), `netCounter` does not exist, and
  zero throw statements exist in the recommend() tree. Both pinned green: button + family 'none' IS
  selected (BOM line, degraded wiring, no signal net); every partless-category tag resolves to its honest
  coverage line, never a throw (guard-and-skip ratified — registry absence stays meaningful). P2 green on
  arrival = the A2 staged red was not orderable (no crash exists); stated per the charter's otherwise
  branch.
- **The fix (#52):** `detectCoverage()` extracted from select() — the single surfacing walk (coverage +
  io audit), pure and selection-independent; #50's future attribution machinery lands here (centralize,
  don't pre-build). New named-part obligation: `mcu.part` with no exact catalog hit → coverage line
  `microcontroller part <mpn>` — 'no matching part in the catalog' (H1) or 'no exact match in the
  catalog; a family-level <family> part was selected instead' (H2 — the substitution stated, not hidden).
  Locked by the **cross-path byte-equality test** (coverage AND unaccountedIo `toEqual` across
  MCU-selected vs family-'none' for identical functions/io — the pots' analogIn folds identically, motor-
  servo's pwmOut doubles identically) and the fold-parity case the charter required.
- **The property suite (#53, tests/properties/, fast-check 4.8.0 — the sole new devDependency, flagged;
  +pure-rand, zero others; no network):** seeded arbitraries over the recon's input space — deduped
  FUNCTION_TAGS (≤6), all 7 families, mcu.part absent-biased/exact/unresolvable, io 0..8 biased 0..4,
  scalar + 1..3-rail supplies over {0,3.3,5,9,12}, minimal constraints, degenerate shapes IN. Fixed
  committed **seed 20260705**, numRuns 1,000 (PROPERTY_RUNS override for deep runs); failures print
  seed + shrink path + minimal counterexample in CI output. **P1 Conservation** — functions (fulfilled ∨
  coverage ∨ family-intrinsic), mcu (family + the named-part clause), audited io (accounted ∨ surfaced ∨
  folded ∨ exempt; plumbing-conservation composing over the same shared tables, attribution-blind by
  ratified scope — #50 is not a P1 violation). **P2 Oracle safety** — validateRequirements on every
  generated input (generator-drift trap), recommend() resolves, emitted BOM/netlist schema-valid; scope
  note in the describe: recommend()→checks; eval plumbing out of generated reach (operator-ratified).
  **P3 Claim integrity** — statuses within the trichotomy, no empty request/reason/scope anywhere,
  renderArtifactText never throws, honesty headings track their blocks.
- **Staged red (the layer catching the bug it exists to prevent):** P1 RED pre-fix at case 20/1000,
  shrunk counterexample `{mcu:{family:'esp32',part:'NOT-A-CATALOG-PART'},…}` with `{seed: 20260705,
  path: "19:0:0:1:…"}` printed — the named-part clause firing live; H1/H2 unit tests runtime-red;
  post-fix all green. **Measured runtime: ~130ms total for 3×1,000 cases** (P1 51ms / P2 38ms / P3 41ms;
  suite wall 1.81s→1.90s) — vs the ≤30s budget.
- **Governance (Part C, Option B-2 as ratified):** `/PROPERTIES.md` is the operator-placed, WRITE-LOCKED
  registry (P1–P3 ratified as drafted; exact content + the three settings.json deny-globs delivered in
  the increment report as separate operator actions — the loop writes neither). The registry meta-test
  (property-registry.test.ts) enforces implemented ⊆ ratified by scanning describe-block P-IDs, and is
  **deliberately RED in this run's gate** (file not yet placed): 357 passed | 21 skipped | 1 designed-red.
  Meta-test logic pre-verified green against the ratified draft (scratchpad copy — the locked path was
  never written).
- **Gate (in-container):** `npm ci` ✓ lint ✓ typecheck ✓ test **357 | 21 | 1 designed-red (46 files)**;
  full eval **9/9, suiteMean 1.000, 0 violations, byte-identical** (S/V/U 5/6/5/7/7/8/6/5/5; coverage
  additions read by nothing in src/evals; no scenario sets mcu.part; evals/ untouched). Degradation
  visibility demonstrated end-to-end (renders captured in the report); new documented boundary: no check
  flags signal-disconnection of a selected part (netlist-graph = power/GND scope) — a Layer 2 candidate.
- **Handoff:** operator places PROPERTIES.md on the branch (meta-test + CI go green) + adds the lock
  globs; review + merge (merge-commit; the PR closes NOTHING — keyword grep verified zero hits); close
  #52 manually once the properties prove the fix, #53 on acceptance. #42 CLOSED earlier today after live
  validation (Part 2b stays deferred on #24).

## 2026-07-05 — M6 #49 fix: recovery transparency — name the values, inform the interviewer, escalate, pre-seed; PR open (Fixes #49)
- **Why:** the first live run of the #48 recovery (DC-motor arm, extraction failed twice) validated the
  survival mechanics but exposed three transparency gaps (**#49**, filed this run, bug+priority:med, M6):
  the message never named the failing values although they existed in-process; the interviewer, asked
  "What parts are not fitting?", GUESSED about system state it cannot observe (confabulation-about-system-
  state — worst for the novices this app targets); and the second failure repeated the identical message.
  Same run also surfaced **#50** (2 buttons + encoder → the encoder's `{digitalIn:2}` consumption absorbs
  the buttons' count; correctly-silent audit, buttons vanish surface-free — cross-tag count attribution,
  #24/#25 territory, unmilestoned, deferred). **Root cause of gap 1 CONFIRMED in recon:** extract() threw
  with `invalidTags` from the SECOND attempt only — a retry failing in a different class discarded the
  first attempt's known values, so the generic nameless wording fired.
- **The four behaviors (operator-approved plan + conditions):**
  1. **Union:** `ExtractionValidationError.invalidTags` = prior ∪ attempt-1 ∪ attempt-2 values — never
     discarded. The message names every one: "I couldn't represent these as known part types: "motor-dc",
     "motor-driver". … I'll keep them in the design notes — you don't need to rephrase them." plus the
     three paths. Session-composed (`recoveryMessage(invalidTags, repeat)` — the repeat state lives in
     the loop, not in generateDesign; `GenerateOutcome` failure arm now carries `invalidTags`).
  2. **Pre-seed (load-bearing, operator):** `extract(transcript, priorInvalidTags?)` — the session
     accumulates every failed generation's values and the NEXT generation's FIRST attempt already carries
     the corrective guidance for them; a pre-seeded attempt that still fails retries with the full union.
     This is what makes the message's notes promise mechanically honest on the next /done.
  3. **The interviewer is informed (one turn, no leak):** `buildInterviewerPrompt(transcript, missing?,
     extractionFailed?)` — the #41 additive-param pattern, byte-back-compat locked. The recovering turn
     (which already skips the judgment) passes the accumulated values; the note carries the HONESTY
     CONSTRAINT verbatim: "state only what this note reports … Never speculate about other causes, and
     never promise these parts will appear in the parts list." The grounded reply enters the transcript,
     so persistence is unnecessary — the no-leak test proves exactly ONE nextTurn call ever carries it.
     Valueless variant ("could not determine which specific parts") keeps the interviewer non-blind on
     non-enum failures.
  4. **Escalation:** failureCount ≥ 2 → "I still couldn't represent these as known part types: …
     Rephrasing is unlikely to help — … I recommend typing /done: I'll generate what I can represent,
     and the rest stays in the design notes." — never the identical message twice. Values-unknown
     boundary: the generic wording first AND repeat (a non-enum failure has no notes fallback — a /done
     recommendation there would be false hope). Consciously accepted (operator): no force-generate floor;
     pathological repeat-failure leaves a live honest session with /quit — the schema stays the contract,
     a faked Requirements is never produced.
- **Tests (+16 deterministic; skips stay 21):** extraction-recovery — union (enum-then-non-enum keeps the
  first attempt's value: the live gap's exact shape), cross-attempt value union, pre-seed in attempt 1 +
  union-on-pre-seeded-failure + empty-prior-is-correction-free, recoveryMessage wording locks (first /
  repeat / generic boundary), generateDesign outcome shape + prior threading (flagged intent-preserving
  updates from the #47 shapes); interview-session — note-threading + escalation e2e, no-leak, accumulated
  pre-seed reaches generate, values-unknown generic + empty note (stub shapes updated); interviewer — the
  system note with the verbatim honesty constraint, valueless variant, nextTurn threading, byte
  back-compat. E7 sharpened (flagged): any failure on the crash-run shape must NAME actual values
  (invalidTags non-empty + recoveryMessage contains each). Staged red at BOTH levels: TS2554/TS2339/TS2353
  across all four seams, then 12 runtime failures with shapes in and the four behaviors absent.
- **Gate (in-container):** `npm ci` ✓ lint ✓ typecheck ✓ test **346 passed | 21 skipped (41 files)** ✓;
  full eval **9/9, suiteMean 1.000, 0 violations, byte-identical** (S/V/U 5/6/5/7/7/8/6/5/5; not in the
  eval path; no schema change; evals/ untouched). ChatApp boundary note: it inherits the richer union on
  the error object; its own display (raw err.message) unchanged — web surfacing parity is an unchartered
  follow-up.
- **Handoff:** operator review + merge (merge-commit; "Fixes #49" the only closing keyword, grep-checked);
  live-validate: the message names the values, the interviewer answers from the report, the second
  failure recommends /done, /done lands motors in notes + the #42 audit lines. #46 (vocabulary) and #50
  (count attribution) remain the operator's open decisions; #42 live validation still pending.

## 2026-07-05 — M6 #47 fix: extraction-failure recovery — the session survives, one honest retry; PR open (Fixes #47)
- **Why:** the DC-motor live run (25 turns: 3× DC motor + 2× L298N + joystick + 3 pots + WS2812B,
  dual-rail): extraction emitted a tag outside the closed enum for the motor/driver parts (they have no
  tags — filed as **#46**, vocabulary, operator-deferred under epic #25), validation correctly rejected it
  (`/functions/2 must be equal to one of the allowed values`), the CLI's catch printed one line and
  exited, and the transcript died with the process (**#47**, filed this run, bug+safety+priority:high,
  M6). The rejection was the honesty layer WORKING; the defect was the session dying around it —
  fail-honest must be fail-recoverable.
- **The retry (conversation-module.ts — the only holder of the raw pre-validation object, so the
  violating VALUES are readable; ChatApp inherits the whole behavior for free, the layering payoff):**
  ONE automatic retry, ONLY on ajv enum-failure at `/functions/N` (regex over our own validate.ts
  formatter, locked by a test against a real invalid tag so an ajv wording change goes red, never a
  silently dead retry). Every other failure class throws immediately — a generic retry could mask
  schema-drift bugs; widening to other enum paths (supply.source, mcu.family) is a separate follow-up if
  live use shows it. The corrective block in `buildExtractionPrompt(transcript, invalidTags?)` names
  EVERY violating value and carries the operator's honesty constraint VERBATIM: **"do not pick a
  similar-looking tag as a stand-in; record it verbatim in notes."** — never nearest-tag (deliberately
  overrides the base guidance's nearest-honest-tag line for the rejected part). A notes-routed part is
  invisible to coverage (known, accepted — #42 Part 2b / #25 territory) but its io counts stay visible:
  the **#47×#42 e2e test** proves motors-in-notes + pwmOut/digitalOut declared → the unaccounted-io
  audit lines render. Second failure → NEW typed `ExtractionValidationError` (errors + invalidTags;
  message format unchanged, the old `/validation/` test green byte-identical).
- **The recoverable session (NEW src/cli/interview-session.ts; interview.ts is wiring-only now):**
  `generateDesign` (extract→recommend→render behind a print sink) returns `{ok:false, message}` instead
  of dying; `recoveryMessage` is grade-6 plain language — names what didn't fit, "Nothing is lost — our
  whole conversation is still here", the three paths (keep talking / `/done` / `/quit`), never a stack
  trace. `runInterviewSession` owns the loop: on failure it says the message and CONTINUES with the same
  transcript; the FIRST post-failure turn **skips the completion judgment** (the latch reset — a
  conversation already judged "done" would otherwise re-terminate instantly and the added turn would
  never reach the interviewer) and goes straight to `nextTurn`; judging resumes the following turn;
  `/done` regenerates over the FULL transcript including everything added since. #39 semantics preserved
  and re-locked in the relocated loop (opening turn, one prompt-back, /done bypasses judgment).
- **Tests (+18 deterministic; skips 20→21):** tests/extraction-recovery.test.ts (module tier: detection
  contract, every-value naming, verbatim honesty sentence, retry-once/never-loop, no-retry-off-charter,
  the #47×#42 backstop e2e, the generateDesign seam incl. transcript-survival, mock additive behavior) +
  tests/interview-session.test.ts (loop tier: failure→continue, latch reset, judging resumes,
  /done-full-transcript, /quit-after-failure, #39 guards). MockLlmClient: additive `structuredSequence`
  + `extractPrompts`. Env-gated **E7**: the crash-run shape either validates or rejects with EXACTLY the
  recoverable typed error. Staged red at BOTH levels: 2 suites failed to load (module + export absent);
  then 6 runtime failures (4 retry-, 2 latch-reset-dependent) with infrastructure in and the two
  chartered behaviors deliberately absent.
- **Gate (in-container):** `npm ci` ✓ lint ✓ typecheck ✓ test **330 passed | 21 skipped (41 files)** ✓;
  full eval **9/9, suiteMean 1.000, 0 violations, byte-identical** (extraction is not in the eval path;
  no schema change; evals/ untouched). Cost posture: at most ONE extra metered call per interview,
  attended surfaces only, never CI.
- **Handoff:** operator review + merge (merge-commit; "Fixes #47" the only closing keyword, grep-checked);
  live-validate the DC-motor shape post-merge; #46 stays open for the vocabulary decision; #42 live
  validation still pending.

## 2026-07-04 — M6 #35 fix: jobFitness unmapped→violated, family-aware MCU-intrinsic carve-out, coverage fold; PR open (Fixes #35)
- **Why:** #35 — the coverage walk reports unmapped tags while jobFitness skips them by design: the scored
  check reads "met" beside an omission line (the contradiction), and an only-unmapped design never runs the
  rule at all. Operator decision: the oracle moves to meet the coverage surface — an unmapped requested tag
  is a VIOLATION — except MCU-intrinsic tags, **family-aware** (operator modification to the plan: an
  affirmative "provided by the MCU" claim must be TRUE for the selected family; atmega+wifi is genuinely
  unfulfillable, so it is violated, not carved out — a cautious flag beats a false capability assurance;
  the uart analogy fails because that exemption suppresses a warning, this one asserts a capability).
- **The three edits + the fold (operator modification 2: fold the coverage side IN — shipping the residual
  would have created a NEW contradiction the day it merged, esp32+wifi "satisfied — provided by the MCU"
  beside "no matching part category"):**
  1. `job-fitness.ts` quantifies over ALL requested tags: intrinsic-for-the-family → never unmet; unmapped
     non-intrinsic → unmet unconditionally; mapped → category-presence unchanged. **SPLIT violated detail**
     mirrors coverage's two reasons — `no part fulfills: motor-servo (no category in the catalog),
     display-lcd (no part in its category)` — so the surfaces agree in verdict AND evidence. Satisfied
     detail: "every requested function is covered by a selected part category or provided by the MCU
     itself" (accurate in all worlds — the second disjunct fires only when the family actually provides
     it). Vacuous branch: functions:[] → 'no functions requested' (direct-call only; the predicate excludes
     it from scored runs). Header rewritten; still always-decidable, still quantifies over tags only.
  2. `rule.ts`: `hasMappedFunction` → `hasFunction` (functions.length > 0) — the only-unmapped design RUNS
     the rule (the asymmetry's worst case is gone). Now-unused FUNCTION_ALLOWED_CATEGORIES import removed.
  3. `part-category.ts`: NEW **`MCU_INTRINSIC_TAGS: Partial<Record<FunctionTag, {providedBy: McuFamily[];
     reason: string}>>`** — wifi/ble → `providedBy: ['esp32']` — plus the shared **`mcuIntrinsicReason(tag,
     family)`** helper that BOTH walks import (single membership implementation — drift structurally
     impossible, the #35 lesson). Family none/other falls through to violated. The former "MCU-intrinsic:
     wifi, ble … skipped" prose (header + table note) now points at the table it formalized. Table home:
     part-category.ts (tag-keyed vocabulary; io-consumption's MCU_INTRINSIC_IO stays field-keyed — sibling,
     cross-referenced).
  4. `trivial-recommender.ts` (fence deliberately amended, coverage region ONLY, zero selection logic):
     the functions walk skips tags intrinsic FOR THE SELECTED FAMILY — nothing is missing, not an omission,
     no coverage line. esp32+wifi: no line + satisfied check; atmega+wifi: line + violated check —
     **the two surfaces agree in every case.**
- **Tests (+11 deterministic; skips stay 20):** flips flagged — evals-rule-applicability `:58-59` (wifi
  N/A → applicable AND satisfied via the carve-out, intent preserved: wifi-on-esp32 never a false defect) +
  NEW only-unmapped applicable-and-violated; evals-job-fitness — wifi-on-esp32 stays `satisfied`
  (intent-preserving comment/title move to the carve-out branch; green before AND after), NEW red cases:
  motor-servo → violated '(no category in the catalog)', **atmega+wifi → violated** (the family-aware
  negative), none+wifi → violated, display-lcd split annotation '(no part in its category)', mixed
  [temperature, motor-servo, wifi] → unmet EXACTLY motor-servo; evals-part-category — `:85-88` title
  updated (assertions byte-identical: wifi/ble stay UNMAPPED) + NEW disjointness invariant (carve-out ∩
  mapped = ∅; providedBy ⊆ MCU_FAMILIES; the rule tests the carve-out first, so overlap would silently
  shadow); recommend-vocab — 3 NEW e2e surface-agreement cases (motor-servo: line + violated; esp32+wifi:
  NO line + satisfied; atmega+wifi: line + violated). **Staged red:** TS2305/TS2339 (missing table) + 12
  runtime failures → the four source edits → 46/46 targeted, 312 total.
- **Wording blast radius (grep-verified before landing):** nothing asserts the old detail strings; src/evals
  never reads `.detail` — both wording changes are assertion- and eval-invisible.
- **Eval safety (re-confirmed in-run):** all 9 scenarios have ≥1 mapped function → old/new predicates agree
  → applicableRuleIds unchanged → expectRules drift check silent; zero scenarios carry unmapped or
  intrinsic tags → every unmet set unchanged → **9/9, suiteMean 1.000, 0 violations, S/V/U byte-identical**.
  Family-awareness changes nothing eval-side (no scenario names wifi/ble). `evals/` untouched.
- **Gate (in-container, run not assumed):** `npm ci` ✓ → lint ✓ → typecheck ✓ → test **312 passed |
  20 skipped (39 files)** ✓ → full eval ✓ (above). Fence: 8 files (4 src + 4 tests), +225/−44 — no evals/,
  no settings.json, no requirements/io-consumption/wiring/fixtures/interviewer/presentation.
- **Delivery:** branch `fix/m6-job-fitness-unmapped` off main `c822456`. **PR-body discipline (the #42
  incident lesson): "Fixes #35" is the ONLY closing-keyword phrase; grep self-check on the body + commit
  message before submission.** PROGRESS.md updated (standing rule). Handoff: operator review +
  merge-commit; #35 closes on merge; live validation of the #42 Part 2a bypass (+ optionally the #35
  surfaces) then manual #42 close.

## 2026-07-04 — M6 #42 Part 2a: the io-consumption audit, coverage-side only; PR open (reference-only)
- **Why:** Part 1 (PR #43, merged `c936b36`) made requested part-classes into tags; this is the BACKSTOP for
  requirements that STILL arrive only as io counts — the #42 blind spot itself (both omission walks quantify
  over tags; `io.analogIn:3` with no tag was invisible end-to-end). Coverage-side ONLY by design decision:
  the audit surfaces to the human and is never scored. **Part 2b (the oracle rule) is DEFERRED, gated on
  #24** — a scored rule whose input is always potentially confabulated is unknown-always, and the M2
  precedent (rule.ts:74-78, form-factor/budget) says perpetual-unknown rules are false assurance — and
  eval-coupled: all 9 locked scenarios pin `expectRules`, and run-eval.ts:105-115 fails self-consistency on
  EXTRA applicable rules, so an oracle rule requires operator edits in locked `evals/` (3–5 scenarios).
  Recorded durably as a #42 comment + a #24 cross-reference at PR time.
- **The module (NEW `src/shared/models/io-consumption.ts`)** — the audit's whole vocabulary AND the pure
  audit function, single-source so Part 2b's future rule imports the SAME objects (walk-parity structural —
  the #35 lesson): `AUDITED_IO_FIELDS = [digitalIn, digitalOut, analogIn, pwmOut, spi]` (**i2c EXEMPT**: its
  own rule pullup-present already audits io.i2c>0 against bus evidence, #17 made it presence-not-count, and
  device-auditing would flag gi-i2c-golden's deliberate device-less shape; **uart exempt** via
  `MCU_INTRINSIC_IO = {uart: dev-board USB bridge}` — a product-posture statement, the WROOM fixture nuance
  noted). `CATEGORY_IO_CONSUMPTION`: pushbutton/sensors→digitalIn, led/relay/strip→digitalOut,
  pot→analogIn, encoder→digitalIn:2, amp→pwmOut, i2c modules→i2c (documented, unaudited);
  **`speaker: {}` explicit-empty** (the amp is the MCU-facing consumer of an audio chain);
  **`mcu`/`resistor` absent by design** (provider/support never consume — the job-fitness
  quantify-over-tags discipline made structural). Fixtureless categories carry entries NOW: the flag
  direction needs none (they can't reach a BOM → contribute 0), but the entries drive the fold and
  auto-account the day a fixture lands.
- **The audit (zero-vs-nonzero):** emit field F iff declared>0 AND accounted==0 AND not intrinsic AND not
  folded, where accounted = Σ quantity × per-unit consumption. No arithmetic-shortfall detection — robust
  to #24 confabulation and benign over-provisioning (tightening is a possible later step). **The fold
  (dedup):** tag-side expected consumption is COMPOSED (FUNCTION_ALLOWED_CATEGORIES ×
  CATEGORY_IO_CONSUMPTION — no second hand-table); a field explained by an unfulfilled MAPPED tag's
  coverage line is suppressed (the pots case: `potentiometer` line appears, analogIn:3 does NOT also flag).
  **Documented residual:** unmapped unfulfilled tags (motor-servo, buzzer, …) cannot fold — no categories
  to compose through — so e.g. motor-servo + pwmOut:4 doubles (servo coverage line + pwmOut audit line).
  Honest-doubled beats silent; self-heals on a future Part-1-style mapping. Output ordered by
  AUDITED_IO_FIELDS; pure, deterministic, unit-tested directly.
- **Surfacing:** `RecommendationResult.unaccountedIo: UnaccountedIo[]` (required sibling of `coverage` —
  same surfacing-not-verdict charter, separate array because it renders under its OWN heading). NEW
  `UNACCOUNTED_IO_HEADING = "Declared connections nothing in this list uses:"` in honesty.ts (single
  source; deliberately NOT the coverage block's "Requested" framing — counts are extraction-DECLARED,
  never asserted, the #24 bound). Lines per field, two-sided wording (e.g. analogIn → "3 analog inputs
  (from the conversation): no part in this list uses an analog input — if you asked for knobs, sliders, or
  plain-voltage sensors, they are missing here; if you did not, this may be over-counted"). Rendered in
  render-text (section 2b, only when non-empty) + ArtifactView (guarded parity section, same constant).
  Audit call sits in select()'s coverage region (collects the mapped-but-uncovered tags the walk already
  distinguishes; consumers = peripheral mains with ×N quantity — the BOM-walk equivalent). **Zero
  selection-logic change**; requirements.ts and part-category.ts untouched (tables only READ).
- **Eval safety (re-verified):** run-eval.ts:92 destructures only {bom, netlist} — coverage and the new
  sibling are invisible to the runner; no rule/registry change → all 9 pinned expectRules untouched;
  belt-and-suspenders: the audit computes EMPTY on all 9 scenarios anyway (act/btn/gi-heldout counts are
  consumer-accounted; gi-i2c/oled i2c is exempt; rest all-zero). **Full eval: 9/9, suiteMean 1.000,
  0 violations, gate=pass — per-scenario S/V/U byte-identical.**
- **Tests (+19 deterministic; skips stay 20 — the audit is fully mechanical):** NEW
  tests/io-consumption-audit.test.ts — the pure-fn matrix (flag core + wording incl. singular; ANY-
  consumption accounts incl. the over-provisioned unit-only shape; quantity multiplication; speaker
  explicit-empty; mcu/resistor never consume; i2c/uart never audited; the pots fold; the unmapped
  no-fold residual; AUDITED_IO_FIELDS ordering) + recommend() e2e (the pots fold end-to-end; **the #42
  bypass** — analogIn:3, no tag → the audit line; per-field clear via button/led; i2c+uart never).
  presentation-render-text + validation-claims-ui: the section under the shared heading, only-when-
  non-empty both surfaces; the two RecommendationResult literals got flagged intent-preserving
  `unaccountedIo: []` additions. **Staged red at BOTH levels:** TS2339/TS2305/TS2353 (missing
  field/export/property) + 17 runtime failures → source → 25/25 targeted, 301 total.
- **Gate (in-container, run not assumed):** `npm ci` ✓ → lint ✓ → typecheck ✓ → test **301 passed |
  20 skipped (39 files)** ✓ → full eval **9/9, 1.000, 0 violations** ✓. Fence: 10 files (8 modified +
  2 new), +144/−9 — no evals/, no settings.json, no requirements/part-category/checks/wiring/fixtures/
  interviewer files.
- **Delivery:** branch `feat/m6-io-audit` off main `c936b36`; PR references #42 **without a closing
  keyword** (operator closes #42 manually after live-validating the bypass case — the #38 precedent for
  user-facing wording); Part 2b deferral comment on #42 + cross-reference on #24 posted at PR time.
  PROGRESS.md updated (standing rule). Handoff: operator review + merge-commit, live-validate the bypass
  + fold shapes via `npm run cli`, then close #42.

## 2026-07-04 — M6 #42 Part 1: part-class function tags (extraction must not degrade parts to io counts); PR open
- **Why (the #42 blind spot, robot-arm run):** three potentiometers were discussed and agreed; extraction
  captured them ONLY as `io.analogIn:3` + notes (no tag existed) and they VANISHED — no BOM line, no coverage
  line, job-fitness MET. Both omission walks (select()'s coverage block, `trivial-recommender.ts:212-227`,
  and the job-fitness rule) quantify exclusively over `req.functions`; anything captured only as a count is
  invisible. Part 2 of #42 (the io-consumption audit) is the backstop and a separate design; THIS increment
  fixes the first line: requested parts become TAGS, which flow through the existing, working guarantee.
- **Surface 1 — 4 new FUNCTION_TAGS, all OBSERVED degradations** (criterion: observed or clearly common —
  breadth is #25's milestone): `potentiometer` (#42 pots → count), `rotary-encoder` (Warhammer run: encoder →
  `button` partial substitution), `speaker` (Warhammer: speaker → `buzzer` mislabel), `audio-amplifier`
  (Warhammer: PAM8302 → nothing). Excluded with reasons: GPS/microphone/camera/joystick (unobserved; joystick
  decomposes to pot+button), power-supply/regulator parts (supply-side domain, #22/#24), servo-driver (never
  discussed in a run). Each tag = enum member (`requirements.ts` — the schema `enum: [...FUNCTION_TAGS]`
  extends at module load; `SCHEMA_BY_NAME.Requirements` identity and the anti-drift `.toBe()` hold — the #33
  mechanism) + a deliberately FIXTURELESS PartCategory + FUNCTION_ALLOWED_CATEGORIES entry (the #33 strip
  pattern; comments state why). NO fixtures, NO wiring templates, NO CATEGORY_TO_ENUM entries — the
  deliverable is honest surfacing, not catalog breadth.
- **Dual surfacing locked (per current design):** requesting a new tag yields the empty-category coverage line
  ("no part available in its category") AND a `job-fitness: violated` claim naming it — identical to the
  strip today. The #35 walk-asymmetry (unmapped tags: coverage reports, job-fitness skips) is deliberately
  untouched. `FUNCTION_IO_FIELD` deliberately NOT extended (fixtureless tags never select a part; the
  quantity path never runs — dead data until a real pot fixture lands).
- **Surface 2 — extraction guidance** (`buildExtractionPrompt`, new block after the #22 power block): every
  requested/agreed part MUST appear as a function tag; io counts describe PIN USAGE and never substitute for
  representing a part; nearest tag only if the part genuinely is that kind, else the nearest honest tag +
  the exact part in notes (mislabeled surfacing beats invisible — the true no-fit residue is Part 2's
  territory); do not drop a tag on catalog doubt. Header comment records the #42 rationale.
- **Tests (dual-tier):** deterministic +6 — 4 per-tag strip-pattern locks (BOM = MCU only, the coverage line,
  the job-fitness violation naming the tag) + schema accepts-all-4/stays-closed + guidance-present (in the
  #33 vocab test file and conversation.test.ts). Env-gated +3 — E4 pots → `potentiometer`, E5 encoder →
  `rotary-encoder`, E6 speaker+PAM8302 → `speaker` AND `audio-amplifier` — in
  conversation-extraction.integration.test.ts, transcript shapes mirroring the live runs; **skips 17→20**,
  CI hermetic (no key in the gate shell; operator runs E4–E6 locally). **Staged red at BOTH levels:**
  5×TS2322 compile errors (the FunctionTag union rejected the literals) + 6 runtime failures (schema rejected
  the tags; coverage showed the unmapped reason, not the empty-category reason; no job-fitness claim;
  guidance strings absent) → source change → all green.
- **Census audit (operator correction honored):** the fixture census literal is **`toBe(12)`**
  (`search-by-category.test.ts:78`) — the plan's "10" was stale (bumped 10→12 in #34; the line's inline
  comment still says "8 → 10", pre-existing and untouched). No fixtures added → literal untouched, test green
  unmodified. The `sd-storage` unmapped-tag probe stays valid (sd-storage deliberately NOT mapped).
- **Gate (in-container, run not assumed):** `npm ci` ✓ → `lint` ✓ → `typecheck` ✓ → `test` **282 passed |
  20 skipped (38 files)** ✓ → full eval **9/9, suiteMean 1.000, 0 violations, gate=pass** ✓ (existing
  scenarios use existing tags; the validators compile the same schema objects). Fence: 6 files, +141/−0 —
  `trivial-recommender.ts` NOT in the diff (zero recommender-core change, the #33 receipt); no `evals/`, no
  `settings.json`, no checks/wiring/fixtures/interviewer files.
- **Delivery:** branch `feat/m6-part-class-tags` off main `5f929f5`; PR references **#42 (partial)** + **#25**;
  **#42 stays OPEN for Part 2 (the io-consumption audit)**. PROGRESS.md updated (standing rule). Handoff:
  operator review + merge-commit, then live re-run of the robot-arm/Warhammer shapes (`npm run cli`); Part 2
  design is operator-side, scoped from the 2026-07-04 recon.

## 2026-07-04 — M6 #39: LLM-based completion + sufficiency detection (replaces the keyword regex); PR open
- **What landed (branch `feat/m6-llm-completion`, off main `9bea4ce`).** Completion detection is now an LLM
  judgment, not phrase matching. Evidence that forced this: the #40 anchor-fix hit its ceiling on the FIRST
  natural conversation after merging — "That works." answering a screen-size question is a whole-message match
  for a listed phrase and terminated mid-scope (identical strings, opposite intent — semantic by
  construction); and the robot-arm run (#39) showed the SUFFICIENCY gap (2 exchanges → near-empty artifact —
  a regex detects phrases, not adequacy). This is the seam the state-machine header always anticipated
  ("M1 stand-in for LLM-driven classification").
- **The judgment (#39, per user turn):** `ConversationStateMachine.judgeCompletion(transcript)` — constructor
  injection of the shared `LlmClient` (optional param, mirroring `LlmConversationModule`; zero-arg
  constructions still compile, ripple = `interview.ts` only). ONE small `extractStructured` call against the
  new internal `CompletionJudgment` schema: `{done, sufficient, missing?}` — done = user signaled finished
  (an affirmation answering the assistant's last question is NOT a finish signal), sufficient = MCU +
  peripherals-with-interfaces + power pinned, missing = brief gap list. Result defensively narrowed
  (`isCompletionJudgment`); completion requires done AND sufficient.
- **Schema placement (layering):** `src/shared/models/completion-judgment.ts` (NEW) — shared/llm registers it
  in `SCHEMA_BY_NAME` and must not reach up into modules/. Same anti-drift referential-identity lock as
  Requirements (mirror `.toBe()` test added). **INTERNAL to the judgment call — NOT part of the Requirements
  contract, NOT wired into validate.ts's ajv.** `requirements.ts` untouched.
- **Deterministic overrides are ABSOLUTE:** `/done` (CLI, intercepted before the transcript — zero LLM by
  construction, untouched) and exact-match **"generate it"** — the ONLY regex that remains
  (`COMPLETION_OVERRIDE_RE = /^generate it$/i`, the #40 essential-message normalization retained so
  "Generate it!" still works). The override bypasses the LLM inside judgeCompletion (spy call-count-0
  asserted) and wins even over a sufficiency objection. **Failure behavior:** ANY judgment error/malformed
  result → `{done:false, sufficient:false}` → interview continues — an LLM outage can never falsely complete
  NOR strand (both escape hatches stay live). No-client construction degrades to deterministic-only.
- **Sufficiency prompt-back (resolves #38's no-confirmation fault for the insufficient case):**
  `done && !sufficient` → the interview does NOT terminate; `buildInterviewerPrompt(transcript, missing?)`
  threads the gap summary as a one-turn instruction ("acknowledge they want to wrap up, ask ONE short
  question about the most important missing item"; byte-identical without `missing` — locked).
  **One prompt-back per interview** (`resolveCompletionAction`, a pure tested helper): missing summarizes ALL
  gaps at once; a REPEATED done after the prompt-back is respected unconditionally — no nag loop.
- **COMPLETION_RE disposition:** the 13-phrase list is REMOVED. Behavior change (stated): whole-message
  "that's all" / "looks good" / "I'm done" no longer complete instantly — LLM-judged in context; only
  "generate it" and /done are instant. **#40 table repurposed, coverage kept:** the 9 MUST-NOT phrases stay as
  deterministic run() locks (the override can never widen back) AND reappear as env-gated real-model NOT-done
  judgments; the that's-all/looks-good/I'm-done **flip to terminated:false was the red-then-green anchor**
  (RED before the regex shrink, GREEN after); 3 structural tests intent-preserved AGAIN (completion turns →
  "generate it"; staged red captured — they went RED on the source change exactly as in #40).
- **Tests:** NEW `tests/completion-judgment.test.ts` (deterministic mechanism: action-rule matrix, override
  zero-LLM, passthrough, failure/malformed → not-done, no-client, prompt contents) + NEW
  `tests/completion-judgment.integration.test.ts` (env-gated real-model: E1 "That works." → NOT done; E2 the
  9 repurposed phrases → NOT done; E3 complete interview + "that's all, generate it" — the comma form
  deliberately exercises the LLM path, not the override → done AND sufficient; E4 robot-arm + "I'm done" →
  done, NOT sufficient, missing names power/MCU). `interviewer.test.ts` +2 (prompt-back threading;
  byte-identical back-compat). `anthropic-llm-client.test.ts` +1 (mirror anti-drift).
- **Cost/latency (stated):** one small structured call per ordinary user turn (~1s, fractions of a cent on
  Haiku 4.5; transcript + ~150-word rubric in, ~30 tokens out); same client/env config (`ANTHROPIC_MODEL`).
  Attended single-operator posture (ADR-0015). Override paths cost nothing.
- **Scope fences held:** NEED detection stays the M1 keyword stand-in (out of #39's scope);
  `interviewer-prompt.ts` untouched (its "type exactly: generate it / /done" line stays accurate);
  `requirements.ts`, `validate.ts`, checks, recommender, `evals/` untouched (eval isolation re-verified:
  src/evals imports only shared/models).
- **Gate (run, not assumed, in-container):** `npm ci` → lint → typecheck → test **276 passed | 17 skipped
  (38 files)** → full eval **9/9, suiteMean 1.000, 0 violations, gate=pass** (byte-identical). Env-gated
  skips **5 → 17** (+12 judgment cases; CI hermetic).
- **Closure:** PR closes **#39 ONLY** (operator decision). #38: commented that the LLM judgment supersedes
  the regex and resolves the phrase-conflation fault; the operator closes #38 manually after live validation —
  a done+sufficient judgment still terminates without confirmation, a design decision to validate by
  conversing.

## 2026-07-04 — M6 completion-regex anchor-fix (interim mitigation for #38): substring → whole-message; PR open
- **What landed (branch `feat/m6-completion-anchor-fix`, off main `a4b3491`).** Fixes the #38 premature
  completion where the interview terminated on a mid-interview affirmation. Root: `COMPLETION_RE` was applied
  **unanchored** (`COMPLETION_RE.test(content)` against the whole turn, `\b(…)\b` wrapping only the
  alternation), so any of the 13 phrases matching as a **SUBSTRING** of a longer answer terminated —
  `"three sounds good"` matched `"sounds good"`.
- **The fix (`conversation-state-machine.ts`), narrow and minimal — changes ONLY how the match is applied:**
  `COMPLETION_RE` re-anchored `/\b(…)\b/i` → `/^(…)$/i` (the **13-phrase list is byte-identical**);
  `isCompletionSignal` now reduces the turn to its essential message — `content.trim().replace(/^[\s\p{P}]+|[\s\p{P}]+$/gu, '')` (strip **surrounding** whitespace + punctuation so `"that's all!"` / `"generate it."` still complete; **internal** apostrophes in `"i'm done"` untouched) — then requires the anchored regex to match the WHOLE string.
- **Scope discipline (held):** did NOT make the regex "smart" about intent, did NOT prune/redesign the phrase
  list, did NOT add a confirmation gate or touch the state-machine structure. `src/cli/interview.ts`
  **untouched** — the explicit `/done` override (`:51-53`, intercepted before the transcript) survives; it is
  not exercisable via `ConversationStateMachine.run()`, confirmed by leaving the file unchanged (diff empty).
- **Tests (`tests/conversation-state-machine.test.ts`), staged red-then-green:**
  - New table `— completion is a whole-message signal, not a substring (#38)`: **9 MUST-NOT** mid-interview
    answers (`"three sounds good"`, `"ok sounds good"`, `"yeah that works for me"`,
    `"go ahead and add a second sensor"`, `"let's build it around an ESP32"`, `"yes, that's it — the DS18B20"`,
    `"that's all the sensors for now"`, `"I'm done with the sensors, what about power?"`,
    `"the power side is all set"`) → `terminated === false`; **5 MUST-complete** whole-message signals
    (`"generate it"`, `"that's all"`, `"looks good"`, `"I'm done"`, and a punctuation case `"Generate it!"`
    locking the normalization) → `terminated === true`.
  - **3 intent-preserving updates** to existing tests that ENCODED the substring behavior (they only passed
    because of the bug): (1) the state-walk's final turn `"That's all, build it."` → `"That's all."` (state
    sequence unchanged); (2) the positive-termination turn `"Build a temperature logger, that works, go
    ahead."` → `"Go ahead."`; (3) the absorbing-state test SPLIT into a need turn (`"A temperature logger."`)
    then a whole-message completion (`"Go ahead."`) — because a whole-message completion turn can no longer
    also carry a need keyword — preserving both the absorbing proof and `toolCalls === [temperature]`
    (`states` now `['ready','complete','complete']`).
  - **Captured staging:** add table → 9 MUST-NOT RED (substring still active); apply source fix → 9 MUST-NOT
    GREEN, the 3 substring-encoding existing tests RED (the proof they encoded the bug); apply the 3
    intent-preserving updates → full file 23/23 GREEN.
- **Change surface (verified):** `conversation-state-machine.ts` (anchor + normalize) + `conversation-state-machine.test.ts` (table + 3 updates). **`interview.ts`, `requirements.ts`, checks, recommender, and `evals/` all untouched.**
- **Gate (run, not assumed, in-container):** `npm ci` → lint → typecheck → test **258 passed | 5 skipped
  (36 files)** → full eval **9/9, suiteMean 1.000, 0 violations, gate=pass** (completion detection is NOT on
  the eval path — the state machine is never invoked by the eval runner). Deterministic passes 244→258 (+14).
- **This is the INTERIM MITIGATION — #38 STAYS OPEN.** The two remaining #38 faults (the phrase set conflates
  topic-level affirmation with completion intent; no confirmation gate) are NOT fixed by anchoring — they need
  the semantic judgment only a model can make, tracked as the LLM-based completion + sufficiency detection in
  **#39** (which supersedes the keyword regex). Cross-linked on #38.

## 2026-07-04 — M6 interviewer + extraction rail-awareness (part of #22): input-vs-logic voltage (Option 1, no schema change); PR open
- **What landed (branch `feat/m6-interviewer-rail-awareness`, off main `65d2044`).** Teaches the two
  conversation surfaces the INPUT-vs-LOGIC voltage distinction so a real conversation stops flattening
  "ESP32 over USB" to `railVolts:5` (the #35 false-flag). **Option 1 — prompting only, NO schema change:**
  `supply.rails?: Rail[]` already exists (#36) and is sufficient; nothing populated it because the
  interviewer only ever asked one flat "rail voltage" and extraction was schema-only.
- **Surface A — `src/modules/conversation/interviewer-prompt.ts` (`INTERVIEWER_SYSTEM_PROMPT`, un-gateable,
  operator tunes live).** Three edits: (A1) the power goal clause now asks what it's plugged into + input
  voltage and teaches that the MCU runs at its OWN logic voltage (ESP32/Pico on 5V USB → 3.3V via regulator;
  Uno → 5V), inferring board logic voltage rather than asking the hobbyist. (A2) NEW sibling rule "Never
  silently assume voltage — surface it the way you surface connections" (the #24 confabulation mitigation):
  state the input-vs-logic correction and any inferred multi-rail out loud for the user to confirm; never
  invent or hide a rail. (A3) the finishing summary now lists each inferred voltage rail.
- **Surface B — `src/modules/conversation/conversation-module.ts` (`buildExtractionPrompt`, gate-able).**
  Was schema-only ("Extract a Requirements object…" + body). Now carries power/voltage guidance:
  `railVolts` = the MCU's LOGIC voltage, never the input when they differ; populate `rails[]` only when a
  genuine second-voltage consumer exists (e.g. a 5V strip alongside a 3.3V MCU); single-voltage designs stay
  single-rail (no `rails[]`) — the common case and the shape of the 34 frozen eval JSONs.
- **Design choice (deliberate, noted for future):** `railVolts` = logic voltage; a bare ESP32-on-USB →
  `railVolts:3.3` with **no `rails[]`** — the 5V USB input is not represented anywhere. Correct for the
  checks (ESP32 runs at 3.3V) and keeps single-rail byte-shape-identical to the eval JSONs, but the
  **input voltage is dropped for single-rail designs**, so input-side checks (adapter sufficiency, regulator
  rating) have nothing to read. Documented future consideration, not a problem now. Escalation fallback if
  prompting proves insufficient: **Option 2 = a schema `inputVolts` field** (structurally separates input
  from logic) — documented, NOT built.
- **Tests — three tiers (red-then-green on the deterministic anchor):**
  - **Deterministic (CI, always run) — `tests/conversation.test.ts`:** D1 `buildExtractionPrompt` includes
    the guidance (`/logic voltage/i`, `/rails/`) and still threads the body — **captured red before the
    Surface-B edit, green after** (the increment's red-then-green anchor). D2 a canned multi-rail extraction
    survives the module's `applyRequirementsDefaults`+`validateRequirements` seam with `rails` intact (the
    one path models.test.ts didn't cover). D3 single-rail ESP32-on-USB stays back-compatible (`railVolts` 3.3,
    no `rails[]`). D2/D3 pass on `main` too — they are seam/back-compat locks, not red-then-green.
  - **Env-gated real-model — NEW `tests/conversation-extraction.integration.test.ts`** (drives
    `LlmConversationModule.extract()` against a real `AnthropicLlmClient` so the guidance is actually in the
    loop — the anthropic test calls `extractStructured` with a hand-written prompt and would bypass it;
    module-scope `HAS_KEY` + `it.skipIf`, self-skips in CI): E1 "ESP32 over USB" → `railVolts===3.3` (KEY
    assertion, not flattened to 5) + `constraint-supply-rail` on an ESP32 BOM is **not `violated`** (the #35
    fix, end-to-end); E2 5V strip + 3.3V ESP32 → rail set contains both 5 and 3.3; E3 all-3.3V → stays
    single-rail. These are the ONLY proof the model actually populates rails; they don't run in CI.
- **Change surface (verified):** `interviewer-prompt.ts` (A1–A3), `conversation-module.ts`
  (`buildExtractionPrompt`), + `tests/conversation.test.ts` (D1–D3) and new
  `tests/conversation-extraction.integration.test.ts` (E1–E3). **`requirements.ts` (schema) NOT touched**
  (no schema change — Option 1), **`evals/` untouched** (extraction is not on the eval path; evals score
  frozen Requirements JSONs).
- **Gate (run, not assumed, in-container):** `npm ci` → lint → typecheck → test **244 passed | 5 skipped
  (36 files)** → full eval **9/9, suiteMean 1.000, 0 violations, gate=pass** (byte-identical — evals don't
  re-extract). Deterministic passes 241→244 (D1–D3); env-gated skips **2→5** (E1–E3 added; CI stays
  hermetic). The 5 dev-only npm-audit advisories are pre-existing/unchanged.
- **Honest limitations:** the interviewer prompt is un-gateable (quality validated by the operator
  conversing post-merge, not by CI); Option 1 is prompting, not structure — "usually right," not guaranteed;
  the real behavioral proof (E1–E3) is env-gated and does NOT run in CI; the two netlist rail-blind gaps
  (rail-to-rail short, wrong-rail pull-up) remain **deferred netlist-rail-identity work**. **#22 stays
  OPEN.**

## 2026-07-03 — M6 power-model rail-awareness (part of #22): multi-rail schema + rail-aware checks (schema+checks only); PR open
- **What landed (branch `feat/m6-multirail-checks`, off main `6029866`).** Stops silent power flattening at
  the schema + check level. `Requirements.supply` gains an **optional** `rails?: Array<{ volts, name? }>`
  (new `Rail` type + ajv array with `additionalProperties:false` items requiring `volts`). `railVolts` +
  `source` stay **required and unchanged**; `supply.required` stays `['railVolts','source']`, so the old
  `{railVolts, source}` shape stays ajv-valid — the 34 locked eval JSONs (`evals/` write-locked, untouched)
  need no migration. `applyRequirementsDefaults` unchanged.
- **The three rail-consuming checks:**
  - `constraint-supply-rail` (the flattening fix): candidate rail set = `[railVolts, ...rails.volts]`
    filtered `>0`; a part is satisfied if its `supply_voltage` matches **SOME** candidate within TOL (0.3V,
    unchanged). **Byte-identical when `rails` absent/empty** → `[railVolts]` → the pre-#22 verdict exactly.
  - `led-resistor-value`: under multi-rail (rails present) returns **`unknown`** — the rail feeding the LED
    isn't determinable without netlist rail identity, so we do NOT guess with the scalar (honest
    not-determined). Single-rail → unchanged scalar Ohm's law.
  - `constraint-battery`: **unchanged** (keys on `source`, unaffected by multi-rail).
- **Honest ceiling (the point of the shallow scope):** this is **coverage-match** (declared rails cover all
  part voltages), NOT **connection-match** (each part wired to its rail). It does NOT touch the netlist, so
  it does **not** close the two rail-blind gaps from recon — the rail-to-rail short (`netlist-graph`
  classifies pins only by `power`/`GND` role, no rail) and the wrong-rail pull-up (`pullup-present` accepts a
  resistor on ANY power net). Both need **netlist rail identity** = deferred future work. Flagged side effect:
  `rails` becomes extractable (requirementsSchema doubles as the extraction tool schema; the anti-drift
  `.toBe()` referential identity still holds), but the interviewer is unchanged, so nothing elicits it.
- **Tests (red-then-green):** new `tests/checks-multi-rail.test.ts` — the flattening fix and its fallback
  side by side: a multi-rail 5V+3.3V design → `constraint-supply-rail` **satisfied**, the SAME parts
  single-rail → **violated**; `led-resistor-value` **unknown** under multi-rail vs decidable single-rail;
  plus explicit single-rail byte-identical fallback cases. `models.test.ts` — accepts multi-rail supply,
  rejects a `rails` item missing `volts` / with an extra prop (old shape validity already asserted). Captured
  the intermediate red: with the schema in but check logic not yet updated, exactly the two multi-rail
  assertions failed (`violated`→satisfied, `violated`→unknown); schema + fallback + existing
  `evals-data-checks` supply-rail cases stayed green.
- **Change surface (verified):** `src/shared/models/requirements.ts` (schema), `src/checks/constraint.ts`
  (constraintSupplyRail), `src/checks/value.ts` (ledResistorValue), + 2 test files. **Netlist model,
  `wiring.ts`, `trivial-recommender.ts`, and `evals/` all untouched** (git diff-stat empty).
- **Gate (run, not assumed, in-container):** `npm ci` → lint → typecheck → test **241 passed | 2 skipped
  (35 files)** → full eval **9/9, suiteMean 1.000, 0 violations, gate=pass** (byte-identical — every eval
  JSON is single-rail → scalar fallback). **#22 stays OPEN** (interviewer elicitation of multiple rails is
  the remaining follow-on; netlist rail identity is further-deferred).

## 2026-07-03 — M6 MCU family→part resolution (#30): atmega328-arduino + rp2040 resolve; MCU_QUERIES extracted (import-only); PR open
- **What landed (branch `feat/m6-mcu-family`, off updated main `0170c50` — #33 merged FIRST per operator
  decision, so no stacking/census conflicts).** The two common non-ESP32 hobbyist families now resolve to
  real MCU parts, so a project on them produces a **complete, wired** artifact instead of a null-MCU
  coverage line + unwired bus. `atmega328-arduino` → `ARDUINO-UNO-R3` (5V board), `rp2040` →
  `RASPBERRY-PI-PICO` (3.3V board); each resolves via a family token that is a substring of exactly one
  fixture (`atmega328` / `rp2040`). New `'Microcontrollers'` → `'mcu'` `CATEGORY_TO_ENUM` row (ESP32 keeps
  its honest `'RF Microcontrollers'`).
- **MCU_QUERIES extracted (operator-chosen approach 2, tightly scoped).** Moved the family→query map to
  `src/shared/models/mcu-queries.ts` (the shared selection-vocabulary layer, beside `part-category.ts`).
  **Confirmed a CLEAN LIFT** (the operator's precondition): the map had exactly two references — its
  definition and one read (`MCU_QUERIES[req.mcu.family]`); pure data on the `McuFamily` type; no resolution
  logic travels with it. **The recommender change is IMPORT-ONLY** (drop the `McuFamily` type import + the
  inline const, add the `MCU_QUERIES` import) — the read site and all of `select()`/`first()`/
  `firstInCategory()` control-flow are untouched (verified in the diff). Every future family is now
  zero-recommender-core, matching the peripheral property #33 proved. **NOT a schema change** — both
  families were already `MCU_FAMILIES` members, so no extraction-semantics change (contrast #21).
- **Bus gating confirmed (#30's point):** wiring is gated `mcu && io.i2c > 0`; once the family resolves,
  the bus wires with the pull-up pair and every `joinI2c` device attaches → `pullup-present` flips
  violated→satisfied. New test proves it (rp2040 + OLED + `io.i2c:1`).
- **Voltage honesty — the tension is #22's, surfaced not papered.** Fixtures carry HONEST logic voltages
  (Uno 5V, Pico 3.3V), NOT fudged to the 3.3V convention and NOT omitted. Consequence, asserted as
  EXPECTED: an RP2040 (3.3V) + 3.3V I²C peripherals on a 3.3V rail → `constraint-supply-rail` satisfied
  (fully-clean demonstrator); a 5V Uno + 3.3V I²C peripherals on one `railVolts` → `constraint-supply-rail`
  **violated** while `pullup-present` stays satisfied (the bus still wires). That multi-rail mismatch is
  the genuine limit of the single-`railVolts` model → **#22's domain, flagged not resolved**. No fixture
  fudge, no `SUPPLY_TOLERANCE_V` change, `src/checks/` untouched.
- **Tests (new + intent-preserving repairs, flagged, red-then-green):** new
  `tests/recommend-mcu-family.test.ts` (5 — resolution, the bus-wiring core proof, and the RP2040-clean vs
  Uno-tension voltage pair; 4/5 failing before the source edits, 5/5 after — the 1 pre-pass was the
  RP2040-clean case, which the OLED alone already satisfies). Two probe swaps in
  `recommend-coverage-count-i2c.test.ts`: #1 `rp2040`→`stm32`, #5 cascade `atmega328-arduino`→`esp8266`
  (both still unresolvable) — **the honest no-resolution coverage path stays locked** (an unresolvable
  family → coverage line + no ESP32 substitution + I²C flagged; intent unchanged, only the probe family
  moved off the now-resolving ones). `search-by-category.test.ts`: `searchByCategory('mcu')` now returns
  all three MCU boards; census 10→12.
- **Gate (run, not assumed, in-container):** `npm ci` → lint → typecheck → test **230 passed | 2 skipped
  (34 files)** → full eval **9/9, suiteMean 1.000, 0 violations, gate=pass** (byte-identical — existing
  scenarios are ESP32/3.3V; `searchByCategory('mcu')` is not on any peripheral-selection path).
- **Live (operator, post-merge — #33 + #30 both in main):** the Arduino clock is now COMPLETE and WIRED
  (Uno in BOM, I²C bus wired + pull-ups, LCD/RTC joined, strip an honest coverage line), with the 5V-rail
  voltage tension honestly flagged (#22). An RP2040 variant is fully clean.

## 2026-07-03 — Vocabulary honesty increment (#21 / M6): rtc + display-lcd SERVED template-only; strip honestly omitted (PR open)
- **What landed (branch `feat/m6-vocab-rtc-lcd-strip`; PR references #21 as "addresses the OBSERVED
  substitutions" — #21 stays OPEN per operator condition):** two new `FUNCTION_TAGS` (`display-lcd`,
  `addressable-led-strip`) — the enum spreads into the ajv validator AND the extraction tool schema by
  referential identity, so the anti-drift `.toBe()` holds; three new `PART_CATEGORIES` + two
  `CATEGORY_TO_ENUM` rows; three `FUNCTION_ALLOWED_CATEGORIES` entries (`rtc` now mapped); two
  append-only fixtures (`LCD1602-I2C`, `DS3231-MOD` — 3.3 V synthetic modules per the relay/OLED
  convention); two `joinI2c` wiring templates (LCD, RTC). **`trivial-recommender.ts`: ZERO changes —
  the diff is the receipt that the M5 data+template property holds** (the OLED increment's "subsequent
  I²C peripherals are template-only" claim, now proven twice more).
- **The strip is DELIBERATELY part-less:** tag + empty category, so `select()` resolves it to the #17
  coverage line "no part available in its category" — an honest omission, never the indicator-LED
  substitute observed live. Its real part + template are **gated on #22** (a 5 V, amps-scale part must
  not be wired onto the flattened single-VCC model). The substitution CLASS (out-of-vocabulary
  peripherals, e.g. GPS) remains OPEN as #25 — explicitly NOT closed by this increment.
- **Tests:** new `tests/recommend-vocab-rtc-lcd-strip.test.ts` (5 — failing-then-passing: 5/5 red
  before the source edits, 5/5 green after). Two premise-repair edits, both intent-preserving and
  flagged, never silent: (a) `recommend-coverage-count-i2c.test.ts` #1 swapped its no-category probe
  tag `rtc` → `sd-storage` (rtc is now served; the SAME select() branch stays locked by a
  still-unmapped tag); (b) `search-by-category.test.ts` fixture census 8 → 10 (append-only catalog
  growth; the "empty query returns everything" intent unchanged). Plus registry assertions for the two
  new templates and a no-template-on-purpose assertion for the strip.
- **Gate (run, not assumed, in-container):** `npm ci` → lint → typecheck → test **225 passed | 2
  skipped (33 files)** → full eval **9/9, suiteMean 1.000, 0 violations, gate=pass** (no existing
  scenario uses the new tags; fixtures are append-only; the MCU query is untouched).
- **Live verification (operator, post-merge):** clock re-run — LCD → `LCD1602-I2C`, RTC → `DS3231-MOD`,
  strip → an honest coverage line. KNOWN partial state on the Arduino run: the atmega MCU stays a
  coverage line, the I²C bus stays unwired (MCU-gated), `pullup-present` honestly reads "not met"; the
  full bus shows on an ESP32 variant. #30 (MCU family → part) completes the Arduino story.

## 2026-07-03 — Governance pass: issue handoff #18–#31 + loop-state debt cleared (no build)
- **GitHub issues are now the tracking surface.** Created 5 labels (`safety`, `priority:high|med|low`,
  `epic`) and the 14 operator-authorized issues from the 2026-06-23 defect/work-item review — bodies
  are the reviewed observation-only drafts verbatim, no solutions: **#18–#20** (A1–A3, resolved by
  #17, closed-on-create), **#21–#25** (B1–B5 open defects; B1/B2 carry `safety`+`priority:high`; B5 is
  the epic tracking #21/#22/#24), **#26–#31** (C1–C6 work-items). No milestones set (operator's).
  First issue is #18 — all of #1–#17 are PRs.
- **Loop-state debt cleared:** PROGRESS.md had gone stale across the M5-closure → CLI → #17 increments
  (it still opened "Current milestone: M3"); rewritten to current reality. The PR #17 increment's
  missing JOURNAL entry is backfilled directly below (dated by its merge, marked backfilled).
- **Standing rule (operator):** every increment report must explicitly confirm PROGRESS.md and
  JOURNAL.md were updated — part of gate-green from now on.
- **Priority posture (operator):** B2 power flattening (#22) stays `priority:high` — hardware-damage
  class, being **designed by the operator in parallel** (a contract-level `supply`-schema decision),
  NOT deferred behind B1. B1 vocabulary (#21) is the next BUILD lane — accepted, not started; the
  strip's real part + template is gated on #22.
- **Gate re-verified this run at `705b56f` (no code change):** `npm ci` → lint → typecheck → test
  **219 passed | 2 skipped (32 files)** → full eval **9/9, suiteMean 1.000, 0 violations, gate=pass**.

## 2026-06-23 — Recommender honesty fixes: coverage, honest counts, one I²C bus (PR #17) — [backfilled 2026-07-03]
_This entry was owed at merge time and backfilled in the 2026-07-03 governance pass — the
per-increment JOURNAL discipline lapsed here; recorded, not silent._
- **What landed (merge `705b56f`):** the three live-CLI-surfaced recommender defects, fixed in
  `trivial-recommender.ts` + the presentation parity pair (`render-text.ts` / `artifact-view.tsx`):
  1. **Silent omission → `RecommendationResult.coverage: UnmetRequest[]`** — a requested function with
     no catalog category, a category with no part, and an unresolvable MCU family now surface as
     honest "Requested but not in the catalog (omitted, not substituted)" lines (heading
     single-sourced in `honesty.ts`). The recommender never substitutes; detection is dedup-aware (a
     multi-function part covering a tag counts as covered).
  2. **Count collapse → honest aggregate:** `FUNCTION_IO_FIELD` maps a function tag to its io count
     (button→digitalIn; display-led/relay→digitalOut); the BOM line carries ×N while the netlist keeps
     ONE wired representative, with the unmissable multi-unit note directly under the BOM.
  3. **I²C: exactly one shared bus** when `mcu && io.i2c > 0` → one pull-up pair, every I²C device
     joins it; the latent `io.i2c:2` dangling-second-bus bug is gone.
- **Boundary held:** no substitution path added (no ESP32 fallback, no `MCU_QUERIES` widening);
  `coverage` is a SEPARATE result field, not a claim (ADR-0014 tiers stay verifier-only); the oracle
  (`src/checks/`) and locked `evals/` untouched; the NUL-escape delimiter line untouched.
- **Verification:** 4 new network-free tests (`tests/recommend-coverage-count-i2c.test.ts`); gate
  green (**219 passed | 2 skipped**); full eval unchanged **9/9, 1.000, 0 violations** (existing
  scenarios are mapped-function + ESP32 + `io.i2c:1`, so the fixes are no-ops for them).
- **Deferred at merge (now issues #21–#31):** silent SUBSTITUTION (LCD→OLED, strip→LED) is upstream
  vocabulary, NOT recommender-detectable — elevated priority; power flattening; MCU family→part
  resolution; the operator-authored eval scenario that would have caught all three at once.

## 2026-06-23 — CLI conversation interface landed (Inc 1 presentation, Inc 2 real LLM client, Inc 3 interviewer + loop)
- **What landed (loop-state):** the first human-usable surface. Inc 1 — single-source ADR-0014 honesty
  phrasing (`src/presentation/honesty.ts`) + plain-text `renderArtifactText` (PR #14). Inc 2 —
  `AnthropicLlmClient` real `LlmClient` backend, env-gated integration tests that self-skip without
  `ANTHROPIC_API_KEY` (PR #15). Inc 3 — the `Interviewer` (assistant-turn generation) + the interactive
  `npm run cli` loop (`src/cli/interview.ts`), wiring the real client → conversation → recommender →
  renderer; prints the extracted `Requirements` before the render as a diagnostic.
- **io-confabulation containment (Inc 3):** the Requirements schema can't represent "io undetermined", so a
  vague brief makes the extractor invent io counts/interfaces. Contained CONVERSATIONALLY — the interviewer
  elicits each peripheral's interface from the human and confirms before completion — not by changing the
  schema. The `INTERVIEWER_SYSTEM_PROMPT` is isolated for live tuning; it is human-judgment, not gate-able.
- **Standing first-iteration lever:** the interviewer system prompt is currently FOLDED into the single
  `complete()` string. If instruction-following is weak, the first fix is a real `system` field on
  `LlmClient.complete` — not prompt-wording rewrites.
- **Deferred to a human-gated contract sweep (NOT authored by the loop):** the io-"undetermined" schema gap
  + an io-from-functions rearchitecture candidate; ADR for the LLM-client/provider decision; recording the
  `presentation/` layer in ARCHITECTURE.md; the SPEC §6 "runs in CI / web app" reconciliation; and the
  stale ROADMAP intro "Current milestone: M3" line. These remain the operator's to write.

## 2026-06-22 — Cost-cap amendment: attended operation is v1's cost control; numeric instrumentation deferred to multi-user (ADR-0015)
- **Decision (operator-gated, ADR-0015):** v1 (single-operator, attended, local) cost control = supervised
  operation under the ~30-turn per-increment cap (ADR-0011), observed and honored. Numeric per-budget token
  instrumentation, the dollar ceiling as an enforced figure, and per-run spend recording are DEFERRED to
  the multi-user / unattended milestone.
- **Why:** read-only audit found the three named budgets have no numeric caps and no instrumentation, and
  the per-run dollar ceiling was never recorded — because every run was attended and within the turn cap,
  and the dollar ceiling is scoped to unattended runs. Building metering now instruments a cost-scaling mode
  v1 does not have.
- **Trigger (hard prerequisite-gate):** the deferred instrumentation MUST exist and be green before crossing
  SPEC §2's "no accounts/auth/multi-tenancy" boundary — i.e. before any multi-user, hosted, or
  unattended-at-scale operation. The trigger is the operating-mode change, not a date.
- **Honesty note:** the per-run spend-note discipline lapsed for the 2026-06-21/-22 runs (M2-redesign → M5).
  Under ADR-0015 that discipline is explicitly deferred (not silently dropped) until multi-user makes it
  load-bearing; attended turn-observation is the v1 control of record.
- **Scope vs ADR-0011:** supersedes only the *implication* that v1 closure needs numeric per-budget caps;
  ADR-0011's per-increment cap, model tiers, stop/stall conditions, and dollar-ceiling *policy* stand. Cap
  changes remain HARD-GATE.
- **Applied:** ADR-0015 created (`decisions/`), ROADMAP M5 Accept + Status amended, CLAUDE.md token-budgets
  pointer added. The proposed SPEC §6 cost bullet was REJECTED by the operator — SPEC.md untouched.

## 2026-06-22 — M5 button + OLED: the {1.0, 1.0} eval gate is REACHED (all 9 golden green)
- **What landed:** the last two archetypes — **button** and **OLED** — on the proven wiring registry.
  Each is a fixture + a `CATEGORY_TO_ENUM` entry + a `WIRING_REGISTRY` template. `btn-golden` and
  `oled-golden` flip green; eval **0.778 → 1.000 (9/9), 0 violations, selfConsistent**. Prior 7 scenarios
  **byte-identical** (before/after snapshot diff). Gate green (**202/202**, 28 suites). This satisfies the
  M5 / ADR-0014 `{1.0, 1.0}` eval-gate criterion. (Full M5 milestone closure — SPEC §6 checklist, token
  budgets, rollback drill — is still pending; the eval gate ≠ the whole milestone.)
- **Button = active-low with an EXPLICIT external pull-up (chosen, with rationale).** `SW1.term2 → GND`;
  `term1 + a fresh GPIO + the pull-up bottom` share one signal net; `pull-up top → VCC`. Chosen over the
  GPIO-direct internal-pull-up topology because the internal pull-up is a **firmware** config invisible to
  the netlist, and a fully-floating input (no pull) is a real hobbyist bug `netlist-graph` cannot catch
  (signal pins may float; ADR-0013 §10). The explicit resistor keeps the pull **visible and reviewable**,
  reuses the LED's proven support-part mechanism, and the catalog already has `resistor`. (Degraded
  GPIO-direct fallback only if no resistor exists — then the internal pull-up is relied on, documented in
  the template.)

### RECORD — OLED ↔ I²C pass: the registry meets the bus-infrastructure pass (composition PROVEN)
- **The integration:** the OLED is the **first I²C peripheral**, so it must share the bus the existing
  pull-up pass ties. The OLED template wires VCC/GND→rails and calls a NEW `ctx.joinI2c(ref, 'SDA','SCL')`;
  the I²C pass (in `serialize()`) then ties registered devices onto the SAME `I2C{n}_SDA/SCL` net as the
  pull-ups — between the MCU master and the pull-up. **Proven, not asserted** (snapshot): `I2C1_SDA =
  U1.SDA1 — DS1.SDA — R1.2`, `I2C1_SCL = U1.SCL1 — DS1.SCL — R2.2`. One shared bus line per signal; **no
  double-wire, no stub** (a test asserts the OLED's SDA/SCL each appear in exactly one net). For an I²C
  design with **no** peripheral device (gi-i2c-golden), the device list is empty → bus nets **byte-identical**.
- **The "zero recommender-core change" nuance (honest):** relay + button added with **zero** lines of
  `trivial-recommender.ts`. The **OLED** additionally needed a **one-time** edit to the I²C
  bus-infrastructure pass (`WireContext.joinI2c` + the pass collecting I²C devices) — this is exactly the
  **"bus-infrastructure dimension" the relay-increment JOURNAL flagged as a future seam**, now realized.
  It is NOT a per-archetype core change: **subsequent I²C peripherals are template-only** (they just call
  `joinI2c`). So the registry's "addable as data + template" property holds, with the bus seam being a
  one-time foundational add (in the same spirit as the registry itself; ADR-0014 says wiring is not
  data-only). Charter **fulfilled, not amended** — see `NOTES/roadmap-status-m5-complete-button-oled.md`.

## 2026-06-22 — M5 wiring registry + relay archetype (act-golden GREEN; eval 0.667 → 0.778, 7/9)
- **What landed:** a **category → wiring-template registry** (`src/modules/recommend/wiring.ts`:
  `WIRING_REGISTRY: PartCategory → WiringTemplate`; each template owns its pins, support parts, and a
  `wire()` into a shared `WireContext`). **ALL peripheral wiring (sensor/led/relay) is now registry-driven**
  — `serialize()` has no per-kind branch. Infrastructure stays framework by design (ADR-0014): the **MCU**
  is the `WireContext` (rail source + GPIO provider, not a peripheral); the **resistor** is a
  template-consumed **support** part; the **I²C pull-up pass** stays a `serialize()` framework pass (see
  the bus-infrastructure record below).
- **Migration proof (load-bearing):** captured `{bom, netlist}` for all 9 scenarios **before** the
  refactor, and again after — **byte-identical across all 9** (the registry expresses every existing
  topology exactly; the migration changed mechanism, not output). Eval held at 0.667/3, same 6 green.
- **Relay archetype (the M5 "first proof", demonstrated):** adding the relay touched **only** a template
  (`wiring.ts`), a fixture (`fixtures/parts.ts`), and a category mapping (`part-category.ts`) — **zero
  lines of `trivial-recommender.ts`** (the recommender core). `act-golden` flipped **green** (5/0/0, not
  hard-capped); eval **0.667 → 0.778 (7/9)**, **2** decided-violations; `oled`/`button` stay red
  (fixture-blocked). This is exactly the ROADMAP M5 / ADR-0014 Decision-2 acceptance: *adding an archetype
  needs no recommender-core change — only data + a template.* Gate green (197/197).

### RECORD — the relay is a relay MODULE, NOT a bare coil: a SAFETY decision the oracle cannot enforce
- **Decision:** the relay is modeled as a **relay MODULE** (integrated driver transistor + flyback diode +
  optocoupler), exposing a logic-level `IN` a GPIO drives directly — **not** a bare relay coil. Reason: a
  **bare coil driven straight from a 3.3 V GPIO is electrically unsafe** — the coil current exceeds what a
  GPIO can source, and the inductive kickback on de-energize needs a flyback diode the bare-coil topology
  lacks. The module folds the driver + flyback into the part, which is also how hobbyists actually wire
  relays.
- **CRITICAL — the structural oracle CANNOT enforce this.** `netlist-graph` only checks for floating
  power/GND pins and power/GND shorts; it does **not** model drive current, GPIO source limits, or flyback.
  So the oracle **cannot distinguish the safe module topology from an unsafe bare-coil topology** — both
  pass identically. The relay-module choice is therefore a **SAFETY decision enforced by human design
  judgment, not by any v1 check** (the ADR-0013 §10 structural ceiling). Had the recommender emitted a bare
  coil straight off a GPIO, the eval would still read green.
- **Future target:** this is a concrete, named target for the **deferred inductive-load / flyback-diode
  safety rule** — the first internal tenant of the ADR-0014 safety-rule pack (Decision 5). Until that rule
  exists, the module-vs-coil safety property lives only in the fixture + template author's judgment (and
  this record).

### RECORD — the I²C pull-up pass stays a `serialize()` framework pass (NOT a template; not an inconsistency)
- The **I²C pull-up pass is bus infrastructure** — driven by `req.io.i2c` (a **bus declaration**), not by a
  function tag — so it stays a `serialize()` **framework pass**, deliberately **not** moved into
  `WIRING_REGISTRY` (which keys on **function-tag → category → peripheral**). It consumes the registry's
  `RESISTOR_PINS` so pin shapes stay uniform, but it is not a peripheral template.
- **Flag (so it is not mis-read as an inconsistency to "fix"):** a parallel **"bus-infrastructure" registry
  dimension** (keyed on bus type) may be warranted **when a second bus type is wired (SPI)** and there are
  two consumers to generalize over. Building it now — with I²C as the sole consumer — would be **speculative
  generality** (a registry of one). Left as framework **on purpose**; revisit at the second bus type.

## 2026-06-22 — Selection-preference policy: FUNCTION_ALLOWED_CATEGORIES array order is the (implicit) lever
- **Mechanism (M4/M5 inc 2):** category-driven selection uses **category-array ORDER** in
  `FUNCTION_ALLOWED_CATEGORIES` as the selection-preference lever — `firstInCategory` tries a tag's
  allowed categories in order and takes the **first catalog hit**.
- **Consequence:** `temperature: ['temperature-sensor', 'temp-humidity-sensor']` now prefers the
  single-purpose `temperature-sensor` (DS18B20) over the combined `temp-humidity-sensor` (DHT22). So a
  temperature+humidity design selects **two single-purpose parts** (DS18B20 + DHT22) rather than **one
  combined part** (DHT22 alone, the old free-text pick).
- **Why the oracle doesn't care:** both satisfy `job-fitness` (category-presence), so the v1 **structural**
  oracle does **not** distinguish them. **Part-count / appropriateness is a selection-quality concern,
  outside the v1 oracle's scope** (ADR-0013 §10 — the oracle certifies structure + decidable physics, not
  fitness). The eval is unchanged (same 6 green) under either pick.
- **Disposition:** array order is the currently-**implicit** preference knob (now documented inline at
  `FUNCTION_ALLOWED_CATEGORIES`). **Revisit preference policy if/when a quality signal that can evaluate it
  exists** (e.g. a "minimal/most-fitting parts" rule, or a deeper validation tier per the ADR-0014 seam) —
  not now (no signal to optimize against; would be unfalsifiable tuning).
- **MCU exception:** `MCU_QUERIES` was **kept, not converted** — the `'mcu'` category is too coarse to
  honor `req.mcu.family` (`searchByCategory('mcu')` returns the one MCU fixture for ANY family, so it would
  mis-select e.g. ESP32 for an `rp2040` request, where the family-keyed path correctly selects nothing).
  Clean family→part resolution (per-family MCU fixtures or an mcu-family attribute to filter on) is future
  work; ADR-0014's "selection becomes data" is about function tags, not MCU family, so this is consistent.

## 2026-06-21 — DEFERRED (validation seam): claim `scope` strings are engineer-readable, not hobbyist-readable
- **What:** the validation seam (ADR-0014) surfaces each structural claim to the user as
  `Structural check — <scope>: met | not met | not determined`, where `<scope>` is currently the **raw
  check `detail` string** — e.g. `D1: R=220Ω ≥ Rmin=65.0Ω`, `no dangling refs; no floating power/GND pin;
  no power/GND short`, `ESP32-WROOM-32: 3.3V ok; WP7113ID: no supply_voltage; CF14JT220R: no
  supply_voltage`. Those strings were written for the **eval log** and are now shown to a **hobbyist**.
- **Why it's a problem (not solved now):** they are engineer-readable but not novice-readable, and some
  read as a *problem even on a `met` claim* — e.g. `no supply_voltage` (an absent spec, not a fault) on a
  satisfied `constraint-supply-rail` claim could alarm a beginner. Verdict wording is now honest
  (`met`/`not met`, header names the structural-only ceiling), but the **scope text itself** is not yet
  audience-tuned.
- **Disposition:** **audience-adaptive claim phrasing** is already a *named deferred extension point* in
  ADR-0014 ("audience-adaptive presentation … off the same claims data"). Deferred to a future increment
  (likely alongside the hobbyist go/no-go vs. engineer claim-ledger split): map `verifierId` → a short,
  plain-English scope label for display, keeping the raw `detail` available for the engineer view. Not a
  v1 blocker; the seam + tier-labeling are the load-bearing parts and are in place.

## 2026-06-21 — Structural-check triage post-NUL-fix: power/GND short FIXED (#1); #2/#3 accepted v1 limits
- **Context:** the NUL-byte fix (separate branch, merged via PR #3) restored line-level diffability of
  `src/evals/checks/structural.ts` and `trivial-recommender.ts` — both had been silently committed
  **binary** via embedded NUL key-delimiters, defeating diff-review through PRs #1–#2. With structural.ts
  readable, a line-by-line review surfaced three coverage points; this increment triages them.
- **#1 — power/GND short — FIXED (genuine correctness bug).** `netlistGraph` scored a design with a
  `power` pin and a `GND` pin on the SAME net (a VCC-to-GND short) as `satisfied` — the floating-pin check
  only verified power/GND pins were connected to *some* net, never that the net's role was compatible.
  Added a short-check: a net carrying both a power-role AND a GND-role pin is now `violated`
  ("power/GND short on net …"). Failing-test-first `tests/netlist-power-short.test.ts` (RED→GREEN); the
  new loop is separate from the delimiter lines, so no NUL escape was retyped.
- **#2 — floating non-power/GND pin — ACCEPTED v1 LIMIT.** `netlistGraph` deliberately does NOT flag a
  declared GPIO/signal pin that is in no net (a spare/unused pin is legitimate; flagging would
  false-positive on correct designs). Scoped to power/GND pins by design.
- **#3 — spurious BOM part — ACCEPTED v1 LIMIT (deferred).** `bomCompleteness` is one-directional
  (netlist→BOM); a phantom BOM line used by no component is low-harm (waste, not danger) — the existing
  ADR-0013 §10 completeness-probe gap.
- **De-overclaiming:** the `netlist-graph` satisfied detail string now reads "no dangling refs; no
  floating power/GND pin; no power/GND short" (was "all power/GND pins connected", which implied more than
  it checks). `bomCompleteness`'s "every netlist part is in the BOM" is accurate (one-directional) and
  left as-is. **The oracle certifies structural well-formedness + power/GND short-freedom — NOT signal-pin
  net-role correctness or BOM-superset-freedom.**
- **Contract:** the ADR-0013 §10 amendment (#1 fixed / #2–#3 accepted) is DRAFTED as a REPLACE/WITH block
  in `NOTES/m2-redesign-contract-diffs.md` (decisions/0013 is write-locked; operator commits).
- **Meta (recorded honestly):** updating PROGRESS.md re-introduced a single NUL byte when the escape was
  typed into the doc — the exact hazard, in the triage doc itself — caught by a NUL-count check and
  stripped via perl. Reinforces the standing rule (NOTES/consulting-log.md): never type the escape into
  any tool input.
- **Gate:** `npm ci`+lint+typecheck+test green; **170/170, 23 suites**; `npm run eval` unchanged (suite
  mean 0.667, 3 violations, all 6 passing scenarios still 1.0 incl. gi-i2c-golden — the I²C pull-up
  topology is not misread as a short). No raw NUL in src/. Branch `fix/netlist-power-net-role`; not tagged.

## 2026-06-21 — M3 increment 2: recommender wires I²C pull-ups; gi-i2c-golden goes green (mean 0.556→0.667)
- **M3 increment 2 COMPLETE (recommender code in `src/`, no `evals/` touched — no lock involved).** Taught
  `TrivialRecommender` to wire I²C bus pull-ups: when `req.io.i2c > 0` and an MCU is present, it selects 2
  catalog resistors per declared bus (SDA + SCL), ties each pull-up top to the VCC rail and its bottom to a
  new MCU SDA/SCL signal pin — the same topology the increment-1 hand-correct design used. `pullup-present`
  is now satisfied for I²C designs.
- **Failing-test-first (the discriminating test promised in increment 1):** new
  `tests/recommend-i2c-pullup.test.ts` — RED before the fix (`pullup-present` violated, expected satisfied),
  GREEN after. Asserts the I²C design scores 1.0 / zero violations with real resolvable pull-up resistors,
  AND that a non-I²C design (io.i2c:0) is left completely unperturbed (no pull-up, no SDA/SCL pins, still
  1.0 — the change is gated on `io.i2c > 0`).
- **Eval movement (`npm run eval`):** suite mean **0.556 → 0.667** (6/9); total decided-violations
  **5 → 3**. gi-i2c-golden flips 0 → **1.0**; the 5 prior passes (sl-golden, sl-heldout, gi-golden,
  gi-heldout, batt-golden) all hold at 1.0 (non-I²C, byte-for-byte unchanged).
- **Violations fell to 3, NOT the estimated 4 — explained (correct, not a regression):** `oled-golden`
  ALSO declares `io.i2c:1`, so the same fix clears its pull-up violation too (2 → 1). oled-golden stays RED
  (score 0) on its remaining **job-fitness** violation, which is **fixture-blocked** (no OLED part — M4). So
  all 3 remaining reds (oled/button/actuator) are once again purely fixture-blocked; no recommender-blocked
  red remains. The extra −1 is genuine recommender progress on oled's pull-up half, visible in the
  continuous secondary signal (ADR-0013 §7).
- **Gate:** `npm ci`+lint+typecheck+test green; **164/164, 21 suites** (+2, the new test). No new
  dependencies, no `evals/` write, no `Part`-schema change, no provider/live-API. Branch `m3-recommender`;
  NOT tagged, NOT PR'd — operator reviews the eval movement before the PR decision (increments 1+2 merge
  together so `main` never carries a deliberately-red commit in isolation).

## 2026-06-21 — M3 increment 1: first discriminating scenario promoted (gi-i2c-golden); gate now measures recommender quality
- **M3 increment 1 COMPLETE.** Authored + promoted the first scenario the gate can use to measure
  **recommender quality, not just fixture presence**: `gi-i2c-golden` (a gpio-indicator that also exposes
  a 1× I²C bus — ESP32 + status LED + I²C pull-ups). Copied byte-for-byte from `eval-proposals/` into the
  locked `evals/scenarios/` (lock lifted for the copy, restored exactly — `git diff` of
  `.claude/settings.json` empty; never staged/committed).
- **The discriminator (proven BEFORE promotion):** the trivial M1 stub ignores `req.io.i2c`, so it omits
  the I²C bus pull-ups → `pullup-present` **violated** → scenario score **0**. Every part it needs (ESP32,
  LED, resistor) is already in the catalog, so this is a **recommender** failure, NOT fixture-blocked. A
  hand-correct design over the **current** fixtures (the stub's output + two CF14JT220R resistors wired
  VCC→SDA / VCC→SCL) scores **1.0** — proving the gap is recommender quality, not catalog coverage.
  Controls: stripping the pull-ups re-trips `pullup-present`; the correct design passes all 8 applicable
  rules; `expectRules` matches the applicable set (no drift).
- **No calibration control added (dedupe check, operator-requested):** promoting a SCENARIO pulls in zero
  calibration controls — `loadScenarios` (scenarios/) and `loadCalibration` (calibration/) read
  independently, no auto-join. The `pullup-present` rule's negative control is already covered by the
  existing `gi-golden__i2c-no-pullup` (+ 4 more `*__i2c-no-pullup`). A `gi-i2c-golden__i2c-no-pullup` would
  be a pure duplicate — NOT created. `find` confirms only the scenario file exists for gi-i2c-golden.
- **New stub floor (locked set, `npm run eval`):** **9 scenarios**, suite mean **0.556** (5/9, down from
  0.625/8 — the new scenario is red), **5** total decided-violations (was 4; +1 = gi-i2c-golden's
  `pullup-present`). Pass: sl-golden, sl-heldout, gi-golden, gi-heldout, batt-golden. Fail: oled-golden
  (2 v), btn-golden, act-golden (**fixture-blocked, M4**) + **gi-i2c-golden (recommender-blocked — the new
  discriminator)**. Gate FAIL (red-and-wired by design); the CI gate of record (ci/lint/typecheck/test)
  stays green and the eval red surfaces only via the non-blocking nightly.
- **Known limit recorded:** `pullup-present` is satisfied on **category-presence** (a resistor tied to
  VCC), so gi-i2c-golden discriminates on pull-up **presence, not value** — the 220Ω fixture satisfies it
  though real I²C pull-ups are ~4.7 kΩ; v1 has no pull-up-value rule (ADR-0013 §10 scope). Candidate for a
  value rule once a richer catalog lands (M4).
- **Gate:** `npm ci`+lint+typecheck+test green; **162/162, 20 suites** (the temporary self-checking probe
  used to prove both halves was removed — the committed discriminating test belongs to M3 proper). No new
  dependencies, no `Part`-schema change, no provider/live-API. Branch `m3-recommender`; not tagged.

## 2026-06-21 — M2 COMPLETE: deterministic-only oracle wired + promoted; tagged v0.2.0-m2 (red-and-wired)
- **M2 oracle redesign complete:** deterministic-only, **LLM-judge DELETED**, rules-as-the-unit. The
  ~10 deterministic rules are the whole oracle; integrity = NCFR (targeted soundness) + non-targeted
  completeness probe; the only human gate is a one-time plain-English rule-statement ratification.
- **Contract realigned** (lock lifted, diffs applied verbatim, lock restored — `git diff` of
  `.claude/settings.json` empty; never staged/committed): new **ADR-0013** (deterministic-only v1 oracle;
  ε=0; §7 M3 false-stall secondary-signal note) + amendments to ADR-0004/0007 (DO-NOT-IMPLEMENT
  banner)/0008/0009, SPEC §5/§6, `evals/README.md`, ROADMAP M2/M3. Commit `50bd0e7`.
- **Promoted into locked `evals/` (copy, not authored — `diff` byte-identical to `eval-proposals/`):**
  `rules.json` (11 statements, citations stripped as unverified), all **8 scenarios** (with `expectRules`),
  **25 negative controls**, and `thresholds.json` = **zero-violations gate `{minScenarioScore:1.0,
  minSuiteMean:1.0}`**. Commit `cfea906`. Nightly **non-blocking** eval (`.github/workflows/eval.yml`,
  schedule + manual only, no push/PR trigger) committed `812e898`.
- **Gate posture: RED-and-wired by design** — full-eval suite mean **0.625** (5/8 pass). The 3 red
  archetypes (oled / button / actuator) are **fixture-blocked (M4), NOT recommender-blocked**; the gate
  of record (`ci.yml`: ci/lint/typecheck/test, **162/162**) stays green and the red surfaces only via the
  non-blocking nightly.
- **M3 increment 1 (BEFORE recommender tuning):** add at least one scenario that is **satisfiable with
  current fixtures AND failed by the M1 stub** — today's gate measures **fixture presence, not
  recommender quality** (no scenario is both satisfiable-now and stub-failing; see the dry-run finding
  below).
- **Open v1 limit (decide at M3 start):** the **spurious-part defect escapes every rule**
  (completeness-probe gap, ADR-0013 §10) — decide whether it earns a v1 rule (e.g. "no orphan/unconnected
  part") or stays an accepted limitation.
- **Tag `v0.2.0-m2`** on the M2-complete commit. (Worked on `main` directly this session, contrary to the
  "branch first" guidance; recovered by creating branch `m2-oracle-redesign-rules-unit` at HEAD for the
  push — `main` is not pushed.)

## 2026-06-21 — M2 dry-run finding: the eval set does not yet isolate recommender quality (recorded, not buried)
**Finding (verbatim, the real result of the stub dry-run against the 8 proposal scenarios):** M2 eval set
does not yet isolate recommender quality. All 5 currently-satisfiable scenarios are already passed by the
trivial M1 stub; the only red scenarios (oled/button/actuator) are fixture-blocked (M4), not
recommender-blocked. The gate today measures fixture presence, not recommender quality. No scenario is
both satisfiable-with-current-fixtures and stub-failing. M3's FIRST task, before recommender tuning, is
to add at least one such discriminating scenario (or strengthen a rule so the stub's output fails
something it currently passes); its absence is also a signal the rule set may under-constrain
(ADR-0013 §10).

- **Dry-run data:** trivial M1 stub scored by the implemented rules over the 8 `eval-proposals/`
  scenarios → suite mean **0.625**, **4 total decided-violations**. Pass (1.0): sl-golden, sl-heldout,
  gi-golden, gi-heldout, batt-golden. Fail (0): oled-golden (job-fitness + pullup-present), btn-golden
  (job-fitness), act-golden (job-fitness) — all fixture-blocked.
- **Posture (operator-directed):** promote ALL 8 scenarios with a zero-violations gate
  (`thresholds.json {minScenarioScore:1.0, minSuiteMean:1.0}`); **M2 ends RED-and-wired**, not green —
  the red surfaces only via the non-blocking full eval (CI `ci.yml` runs only ci/lint/typecheck/test;
  no eval is per-push). The 4 unverified rule citations were STRIPPED from `eval-proposals/rules.json`
  (must not ship in the locked oracle looking authoritative; the deterministic check is the gate).
- **Completeness-probe gap (also on the record):** a spurious redundant part (resolvable, in the BOM,
  floating passive pins) passes EVERY deterministic rule and escapes — NCFR proves rule soundness, not
  completeness (ADR-0013 §10); surfaced + recorded, not gated.

## 2026-06-21 — M2 redesign increments 4–7: judge DELETED; deterministic-only oracle COMPLETE
- **Pre-deletion gate (operator-required grep):** the M3 false-stall forward-note had not landed →
  STOPPED, drafted it (ADR-0013 §7: binary scores hide within-scenario progress, so M3 stall-detection
  uses a continuous secondary signal = total decided-violation count; the gate stays binary) + an
  ADR-0007 "DO NOT IMPLEMENT IN V1" banner. Both folded into `NOTES/m2-redesign-contract-diffs.md`
  (`1a42c0c`). Operator then directed the deletion explicitly (code leads contract; the write-locked
  diffs land separately — they are NOT yet committed, so SPEC/evals-README/ADR-0007 temporarily describe
  the deleted judge, by operator choice).
- **Increment 4 (`1f6c0ab`) — DELETE the judge.** `scoreScenario` deterministic-only → score is BINARY
  {0, 1.0} (unknown excluded; any violation hard-caps); the per-scenario `violated` count is kept as the
  M3 secondary signal. Removed judge from run-eval/run-calibration; deleted `src/evals/judge/*`,
  `judgeMean` threading, `loadRubrics`, `CalibrationItem.rubric`, the `Rubric` type, and the two judge
  tests. NEW `tests/evals-no-judge.test.ts` (CI-safety, replacing `judgeModel === 'mock'`): judge dir
  absent, no judge in the public surface, no v1 file imports judge / threads judgeMean.
- **Increment 5 (`06845df`) — rule applicability.** `checks/rule.ts`: RULE = check + `applies(ctx)`;
  `runRules(ctx)` runs ONLY applicable rules, so N/A is excluded from the denominator (not a vacuous
  "satisfied"). Universal rules always apply; conditional rules on a feature (LED, I²C, mapped function
  tag, requested constraint). `Scenario.expectRules` (optional drift check). `SuiteScore.totalViolations`
  = the M3 secondary signal.
- **Increment 6 (`fbbfc4b`) — completeness probe + drop perpetual-unknown rules.** `nonTargetedControls`
  (a spurious-part defect that ESCAPES every rule = an honest coverage gap, + a caught breakage) +
  `completenessFrom` (caught/escaped/escapedIds) — probes rule-set COMPLETENESS, where targeted NCFR only
  proves soundness. Dropped `constraint-form-factor`/`constraint-budget` from the scored RULES
  (`NOT_EVALUATED_RULE_IDS`; surfaced in the report).
- **Increment 7 (`aebdb14`) — regenerate proposals.** Rules-based: `rules.json` (11 plain-English rule
  statements + optional citations on 4), scenarios with `expectRules`, self-validated controls (mutation
  must CAUSE the violation — drops no-op controls for not-yet-satisfiable archetypes). No cited rubrics.
  Regenerated `eval-proposals/` (34 files) + rules-based README.
- **Gate:** `npm ci`+lint+typecheck+test green at every increment; **test 162/162, 20 suites**;
  `eval:smoke` empty-oracle + exit 0 with no judge and 34 drafts present. No new dependencies.
- **DETERMINISTIC-ONLY v1 ORACLE COMPLETE (redesign R1–R3 + 4–7).** Remaining work is HUMAN-GATED:
  commit the contract diffs (`NOTES/m2-redesign-contract-diffs.md`); ratify the rule statements; promote
  scenarios/controls into locked `evals/`; set `evals/thresholds.json`. No `evals/` authoring, provider/
  live-API, or `Part`-schema change by the loop.

## 2026-06-21 — M2 ORACLE REDESIGN: additive core (R1–R3) built; PAUSED before deleting the judge
- **Plan APPROVED (2026-06-21)** with three operator corrections, all folded into the plan
  (`~/.claude/plans/plan-mode-draft-crispy-rose.md`): deterministic-only oracle, **rules-as-the-unit**,
  **LLM-judge cut from v1**, **+ a job-fitness rule**. Integrity stays NCFR-via-mutator (soundness) +
  non-targeted controls (completeness probe); the only human gate becomes a one-time plain-English review
  of the ~10 rule statements. An adversarial Plan-agent review surfaced the load-bearing risk (NCFR
  proves soundness, not completeness — the mutator is derived from the rules) — recorded in §10.
- **Operator corrections (CHANGE 1–3, applied):** (1) scenario scores are **binary {0,1.0}** (unknown
  excluded + any violation hard-caps), so the suite quantum is `1/N_scenarios`, **ε = 0** under a temp-0
  recommender (no jitter); all-unknown scenario → `null`, excluded from the suite mean. (2) a **build-time
  invariant** (every fixture `Part.category` mapped, else build failure) makes job-fitness genuinely
  always-decidable — no unmapped-category false-fail. (3) **DELETE** the judge (not quarantine); keep
  ADR-0007 superseded-for-v1; recoverable from git.
- **Additive redesign increments (each: failing→passing tests, full gate green, own commit):**
  - **R1 (`1c185d3`)** controlled vocabularies (`checks/part-category.ts`) — `PartCategory` enum +
    exact-match `CATEGORY_TO_ENUM` + many-to-many `FUNCTION_ALLOWED_CATEGORIES`; build-time coverage
    invariant; `FUNCTION_TAGS` confirmed a closed literal-union enum (not a `string` alias).
  - **R2 (`11e1428`)** `job-fitness` rule — per requested function tag, ≥1 BOM part of an allowed
    category; quantifies over **tags only** (support parts never trip); exact enum lookup, frozen at
    category-presence; always-decidable. Registered (new `FITNESS_CHECKS`).
  - **R3 (`99645be`)** synthetic temperature-only fixture **DS18B20** (decision-2) + `wrong-category`
    mutation (DHT22 temp+humidity → DS18B20 temperature-only): the control trips job-fitness while
    staying resolvable/structurally sound — a clean single-target category mismatch (both control halves
    satisfied: known-good passes, mutant caught).
- **Gate:** `npm ci`+lint+typecheck+test green at every increment; **test 161/161, 19 suites** (+20 over
  the prior 141). Typecheck caught a missing `FunctionTag` re-export; fixed. No new dependencies. The new
  DS18B20 fixture left search/recommender behavior unchanged (DHT22 stays first for `temperature`).
- **STOP — PAUSED before redesign increment 4 (DELETE the judge).** That change makes the write-locked
  SPEC §5 / `evals/README.md` / ADR-0007 factually wrong about the code, so it must be sequenced with the
  operator's contract diffs (plan §5) — I won't unilaterally create a code↔contract divergence on locked
  files. Handing back: commit the contract diffs (or confirm "delete now, diffs after"), then I continue
  with increments 4–7. No `evals/` authoring, no provider/live-API, no `Part`-schema change this session.

## 2026-06-20 — M2 increment 9: proposal staging + loop-drafted citation proposals → ENGINE COMPLETE
- **Increment 9 (`7fe311f`):** `src/evals/proposals/` — the proposal-staging mechanism + the loop's
  first drafts for the ratified archetypes.
  - **Citation is type-level mandatory:** `RubricAssertionDraft.citation` is required; `Citation.verified`
    is the literal `false`, so the LOOP can never self-certify a citation — only a human flips it on
    promotion. Citations name source + url + locator + a specific, preferably quantitative claim
    (Ohm's law, Vf/If, operating voltage) so a non-EE can verify by reading.
  - **Writer targets `eval-proposals/` ONLY:** Node fs is NOT permission-gated, so the writer has a
    defensive basename guard and a test asserts nothing is ever written under `evals/`.
  - **Self-validated negative controls:** only mutations whose target check actually flips to `violated`
    are kept (e.g. `short-resistor` is dropped for the resistor-less sensor-logger).
  - **Generated 39 drafts** for 6 archetypes (sensor-logger, gpio-indicator, i2c-oled, button-input,
    actuator-control, battery-sensor): 8 scenarios, 13 cited assertions (Adafruit/SparkFun/Arduino/
    datasheet), 25 negative controls + `eval-proposals/README.md` (the human promotion workflow).
  - **Zero score effect re-verified:** with all 39 drafts present, `eval:smoke` STILL reports
    empty-oracle + exit 0 — the runner reads `evals/` only; drafts are inert until promoted.
- **Gate (run, not assumed):** `npm ci`+lint green; **typecheck caught a real error** (a partial `io`
  not satisfying the full `IoCounts` type — runtime worked via type-stripping, tsc did not), fixed
  before commit; test **141/141 across 17 suites** (+7). No new dependencies.
- **M2 ENGINE COMPLETE (loop increments 1–9).** Everything loop-buildable in the autonomy envelope is
  built and gate-green. **STOP — the rest is HARD-GATE human work:** verify the 13 drafted citations →
  promote approved scenarios/rubrics/negatives into the write-locked `evals/` → pin the judge (different
  family than the maker) + run `eval:calibrate` with `FABRICIUS_ENABLE_PINNED_JUDGE=1` → record
  precision/recall + ε → set `evals/thresholds.json`. That calibration sign-off is what turns the wired
  gate green and unblocks M3. The loop did NOT author `evals/`, pin a judge, touch a provider/live-API,
  or change the `Part` schema.

## 2026-06-20 — M2 increments 5–8 built (judge tier · runner · calibration · mutator); STOPPED before increment 9
- **Pre-work — two standalone housekeeping commits (operator-directed):**
  - **Permission-allow widening (`c554271`):** added `npx vitest|tsc|eslint|prettier *` and
    `git push|fetch|pull *` to `permissions.allow`; removed the now-shadowing `git push *` / `npx *`
    from `permissions.ask` (ask > allow, so they'd have shadowed the new allows; arbitrary npx still
    falls to a default-mode prompt → safety unchanged). **Deny rules UNCHANGED** (force-push, rm -rf,
    sudo, secret reads, anchored contract locks). Verified: SPEC.md write still DENIED; the four npx
    dev commands run un-prompted.
  - **ROADMAP M1→M2 (`190be5c`):** committed the operator's own `Current milestone: M2` edit, staged
    alone.
- **Increments (each: failing→passing tests, full gate green in-container, own commit):**
  - **5 (`de1aec2`)** `src/evals/judge/` — `JudgeClient` + `MockJudgeClient` (the CI judge;
    `descriptor.model === 'mock'` is the CI-safety invariant, asserted) + `aggregateAssertion/
    aggregateScenario`: N=5 mean + **unbiased sample variance** (ε for M3 stall-detection). ADR-0007.
  - **6 (`9b031d9`)** `src/evals/io/` + `src/evals/runner/` — loaders read source-of-truth **only from
    `evals/`**; there is **no** function that reads `eval-proposals/` (a test asserts the runner AND the
    loader ignore a well-formed draft staged there). **Empty-oracle bootstrap** → `status:'empty-oracle'`
    + exit 0 ("gate wired, not green") keeps CI green before any human authoring. Report emitter (pure
    JSON + table). **Wired `eval:smoke|eval|eval:calibrate`** to the real runner via **vite-node** (no
    new dep); the CLI instantiates ONLY Trivial+Fixture+Mock — no live model/network. Verified in-
    container: all three scripts emit the banner and exit 0.
  - **7 (`4da4207`)** `calibration-metrics.ts` (PURE confusion → precision/recall/**negative-control-
    failure-rate** = TN/(TN+FP)) + `loadCalibration` + `runCalibration`. A mock judge tuned to a KNOWN
    confusion matrix lets the test assert EXACT metrics (0.5/0.5/0.5; NCFR=1 when all bad caught) —
    validating the metric code, not a model.
  - **8 (`a83ee21`)** `mutator/` — 5 deterministic mutations, each mechanically breaking a good artifact
    to target ONE check (short-resistor→led-series-resistor, dangling-ref→netlist-graph, drop-bom-line→
    bom-completeness, mismatch-rail→constraint-supply-rail, i2c-no-pullup→pullup-present); a test proves
    each target flips satisfied→violated and end-to-end NCFR=1. **Env-gated `PinnedJudgeClient` skeleton**
    — constructor throws unless `FABRICIUS_ENABLE_PINNED_JUDGE=1`, injected transport, no provider/
    credentials/network shipped; re-confirmed `eval:smoke` exits 0 with the env unset.
- **Gates (run, not assumed):** `npm ci`+lint+typecheck+test green at every increment; test **134/134
  across 16 suites** (+30 over the checkpoint's 104). Typecheck/test caught real errors mid-build (e.g.
  a `normalizeAttributeValue` import path), fixed before commit. No new dependencies. Attended/
  supervised session; well within the per-increment cap; no unattended metered run → no dollar figure.
- **Scope discipline / CI-safety:** the loop built ONLY the engine in `src/evals/`. **No live judge in
  CI** (MockJudgeClient everywhere; PinnedJudgeClient env-gated and never instantiated). **No `evals/`
  authoring, no provider/live-API, no `Part`-schema change.** Synthetic in-test fixtures only.
- **STOP — operator-directed hard stop after increment 8.** Increment 9 (proposal staging / draft
  generation) **NOT built**; handing back so the operator reviews the proposal mechanism first. Then:
  increment 9, then the human oracle-authoring + judge calibration that turns the wired gate green.

## 2026-06-20 — M2 deterministic core (increments 1–4) built; STOPPED at the firm checkpoint
- **Pre-work — permission-lock fix (commit `3f3903b`, standalone, operator-directed):** the contract
  write-lock globs used a `./` prefix that matched the `evals`/`decisions` path segment ANYWHERE, so
  `src/evals/**` (the loop-buildable engine, per the approved plan) was wrongly denied. Re-anchored
  every contract deny rule to repo root with a leading slash (`/evals/**`, `/decisions/**`, `/SPEC.md`
  …). **Verified empirically in-session:** write to `src/evals/` ALLOWED; writes to top-level `evals/`,
  `decisions/`, and SPEC/ARCHITECTURE/ROADMAP/CLAUDE.md all DENIED. Protection of oracle data + contract
  docs unchanged; only the over-broad `src/evals/` false-positive removed. (ROADMAP M1→M2 status update
  was the operator's own edit, left untouched — my probe write to it was correctly denied.)
- **Increments (each: failing→passing tests, full gate green in-container, own commit):**
  - **1 (`985a931`)** `src/evals/attr/attribute-access.ts` — typed sparsity-safe accessors
    (`findAttribute/numericAttr/boolAttr/stringAttr`); contract **`undefined === data-absent`** (→
    `unknown`). Implements the `numericAttr` helper ARCHITECTURE.md named but had no code for.
  - **2 (`ee834bb`)** `src/evals/checks/` — pure check framework (`(ctx) => {id,status,detail}`,
    single-source registry, runner) + the **4 always-decidable structural checks** (`parts-resolvable`,
    `bom-completeness`, `netlist-graph`, `led-series-resistor`). First three PROMOTE the structural
    assertions formerly inlined in `tests/recommend.test.ts` into reusable, registry-backed checks
    (that M1 test keeps its own copy — different role, intentional).
  - **3 (`2c6986e`)** data-dependent **value + constraint checks**, where the `satisfied|violated|
    unknown` trichotomy is load-bearing: `led-resistor-value` (Ohm's law; unknown on absent Vf/If/R/
    rail), `pullup-present` (I²C-scoped graph rule), and 6 `constraint-*` checks. An UNREQUESTED
    constraint returns `unknown` (excluded from the denominator, not a free pass); `constraint-budget`
    is `unknown` by construction — Part has no price field (decision 1). `units.ts` returns `undefined`
    (→ unknown) for unrecognized units rather than guessing a scale.
  - **4 (`41df041`)** `src/evals/scoring/` — `unknown` EXCLUDED from the denominator; any `violated`
    **hard-caps** the scenario to 0 (a high judge mean cannot rescue a real mechanical failure,
    ADR-0004); per-archetype suite rollups (ungraded scenarios excluded from means); `UNSET` thresholds
    ⇒ `gate.passed = null` ("wired, not green"). Judge mean is a plain param ⇒ fully testable before any
    judge exists.
- **Gates (run, not assumed):** `npm ci` green every increment; lint green; **typecheck caught 3 real
  errors across the build** (a dead import, a mis-homed `CheckResult` import, an over-narrow inferred
  param type) — all fixed before commit; test green ending at **104/104 across 11 suites** (+67 over
  M1's 37). No new dependencies. Attended/supervised session under human watch, well within the
  per-increment cap (≪ 30 turns); no unattended metered run → no dollar-ceiling figure.
- **Scope discipline:** the loop built ONLY the engine in `src/evals/` (deterministic harness plumbing).
  **HARD-GATE items untouched:** no `evals/` authoring, no judge model, no provider/live-API, no
  `Part`-schema change. Synthetic in-test parts only (no fixture-catalog change yet — archetype-3–5
  fixtures, decision 2, deferred to the increment that needs them).
- **STOP — firm checkpoint (decision 6).** Increments 1–4 done; handing back for human review before
  the judge/runner (increments **5–9**: MockJudgeClient + N=5 aggregation → io/ loaders (evals/-only)
  + empty-oracle bootstrap + wire `eval:*` scripts → calibration metrics → mutator + env-gated pinned
  judge → proposal staging). **Not tagging, not proceeding past the checkpoint.**

## 2026-06-20 — M1 tagged v0.1.0-m1; M2 eval-harness plan APPROVED (persistence-only, no build)
- **M1 tagged** `v0.1.0-m1` by the operator between sessions — M1 milestone complete.
- **M2 plan** drafted in plan mode (grounded by explore + design agents), reviewed, and **APPROVED**
  with one correction + six resolved decisions. Full plan saved at
  `~/.claude/plans/plan-mode-draft-crispy-rose.md` (NOT auto-loaded on resume — read it first next time).
- **Correction (operator):** the runner reads scenarios/rubrics/calibration/thresholds **only from
  `evals/`**, **never from `eval-proposals/`**. Drafts staged in `eval-proposals/` have zero effect on
  any score until a human promotes them into the write-locked `evals/`. A test will assert the runner
  ignores `eval-proposals/`. Baked into the plan (§3/§5/§6).
- **Decisions:** (1) `constraint-budget` ships as honest `unknown` — **no Part-schema change**; (2) loop
  adds minimal synthetic shape-replica fixtures for archetypes 3–5, full realism stays M4; (3) archetypes
  + grounding corpus (Adafruit/SparkFun/Arduino/datasheets) ratified; (4) judge model deferred to
  calibration, human-pinned **from a different model family than the maker**, never in CI; (5)
  `eval-proposals/` staging confirmed, write-lock not broadened to `eval*`; (6) **firm checkpoint** after
  the deterministic core.
- **Architecture (recap):** loop builds the runner ENGINE in `src/evals/` (deterministic-first checks +
  a mock judge; gate-green; synthetic in-test fixtures); the human authors oracle DATA in locked
  `evals/`. No live judge in CI ever; empty-`evals/` bootstrap keeps CI green pre-authoring ("gate wired,
  not green"). **Build entry point: increments 1–4 (deterministic core), full gate green per increment,
  then STOP for review** before the judge/runner (5–9).
- **This session = persistence-only (operator directive):** recorded the approved plan into PROGRESS.md +
  JOURNAL.md; wrote standing guidance to **`NOTES/consulting-log.md`** (deliberately NOT an ADR — the
  `decisions/` write-lock was left **untouched**, no lock lifted). **No build started; no contract-file
  edits.**
- **Standing-cleanup verified (read-only):** the operator's flagged stale `/opt/homebrew/bin/gh` git
  credential helpers are **confirmed present** as per-host entries in `~/.gitconfig`
  (`credential.https://github.com.helper` and `…gist.github.com.helper`) — a macOS Homebrew path absent
  in this Linux container (leaked from the host gitconfig). Harmless today (git falls through to the
  VS Code remote-containers helper; `gh auth status` green), but stale. Recorded in NOTES for cleanup.
- **Eval delta / token spend:** n/a (no build this session).
- **Handoff:** next session — read the plan file, then build M2 increments 1–4 under the autonomy
  envelope (deterministic harness plumbing only); HARD-GATE items (authoring `evals/`, judge calibration,
  provider/live-API, `Part`-schema change) stay human-only.

## 2026-06-20 — M1 increment 2: conversation state machine → all M1 ROADMAP criteria met (gate green)
- **Increment (ADR-0005, structural):** `ConversationStateMachine` — a deterministic, pure-over-frozen-
  transcript control-flow unit kept DISTINCT from extraction. States `gathering→ready→complete`
  (complete absorbing); fires `component-search` tool-call descriptors when a user turn expresses a
  component need (deduped per turn, ordered by appearance); termination is conditional on a completion
  signal. M1 keyword detectors are the stand-in for M3 LLM classification — the state/transition/
  termination/tool-call CONTRACT is what's frozen, not the detectors.
- **Tests (distinct from extraction, per the explicit instruction):** `tests/conversation-state-
  machine.test.ts` (9) — transition history by equality; termination POSITIVE and NEGATIVE (proves it's
  conditional, not always-true) + absorbing-terminal (no firing after complete); tool-call firing
  POSITIVE and NEGATIVE + per-turn structure + "fires only on user turns" + fired queries reach the
  fixture adapter and return structurally-valid `Part[]` (structural wiring, NOT recommendation quality).
- **Scope discipline:** NO recommendation-quality work (M3). Extraction coverage was NOT treated as
  substituting for state-machine coverage — separate module, separate file, separate behavior.
- **Typecheck finding (real):** TS flagged `state === 'complete'` post-`forEach` as no-overlap — control
  flow can't see that `forEach` invokes the callback, so `state` read as the literal `'gathering'`.
  Fixed by deriving `finalState`/`terminated` from the recorded steps, not the closure-mutated variable.
- **Gates (run, not assumed):** `npm ci` green (184 pkgs, no dep change); `lint` green; `typecheck`
  green; `test` green **37/37**, 7 suites (+9 over increment 1).
- **M1 status:** ALL ROADMAP M1 acceptance criteria now met — transcript→Requirements asserted;
  Requirements→artifact validates; conversation transitions/termination/tool-call firing; UI→artifact
  e2e. **Stopping here per instruction: handing back for the human-gated M1 tag. NOT tagging, NOT
  rolling into M2.**
- **Eval delta:** n/a (harness is M2).
- **Token spend:** loop-build — not separately metered (M2); attended/bypass session under human watch,
  well within the per-increment cap (≪ 30 turns). No unattended metered run → no dollar-ceiling figure.
- **Handoff:** Next is the human M1 tag + rollback drill, then M2 (deterministic harness plumbing only;
  authoring `evals/` / judge calibration / provider stay human-only).

## 2026-06-20 — M1 increment 1: recommender + React UI slice (schema-valid, gate green)
- **Pre-work (this session, manual-approve):** corrected the stale ROADMAP status line (M0→M1) before
  locking it; tagged the devcontainer milestone `v0.0.2-devcontainer` (annotated, on the devcontainer
  commit); added contract write-locks to committed `.claude/settings.json` (Edit/Write/MultiEdit deny
  for `evals/**`, `decisions/**`, SPEC/ARCHITECTURE/ROADMAP/CLAUDE.md) and **empirically verified** them
  (3/3 probe edits denied; rules live in-session). Loop-memory files (PROGRESS/JOURNAL) stay writable.
- **Increment (M1 slice, ADR-0010 / ADR-0005 / ADR-0006):**
  - `TrivialRecommender` — deterministic `Requirements → {bom, netlist}` over the fixture catalog. No
    LLM dependency (hardcoded M1 logic); prose-then-serialize *shape* preserved via `plan()` →
    `{bom, netlist, rationale}`, with `recommend()` returning the `{bom, netlist}` contract subset. New
    file alongside the `recommender.ts` interface (mirrors fixture-provider / mock-llm-client pattern).
  - Wiring builder emits an internally-consistent netlist (shared VCC/GND rails, per-peripheral GPIO
    signal nets, LED-through-resistor) — schema-valid AND referentially sound (no dangling pins).
  - Minimal React `web` module: `ArtifactView` (BOM table + wiring list) + `ChatApp` (injected
    conversation/recommender/provider — deterministic, offline). Kept OUT of the core barrel so Node
    core never pulls React/DOM (ARCHITECTURE module boundaries).
  - Tests: `tests/recommend.test.ts` (6, e2e schema-validation = M1 acceptance + structural checks) and
    `tests/ui-artifact.test.tsx` (1, UI→artifact via happy-dom + Testing Library). Tooling: esbuild
    automatic JSX (no plugin), happy-dom opted in per-file so the default test env stays node.
- **Scope discipline:** NO recommendation-quality work (that is M3 behind the M2 harness). M1 is split —
  this increment is the recommender + UI slice; the conversation **state machine** (transitions/
  termination) is increment 2. **M1 milestone is NOT yet complete; not tagged.**
- **Gates (run, not assumed):** `npm ci` green (184 pkgs); `lint` green (caught a dead `Netlist` import,
  fixed; `.tsx` rule coverage verified via a probe); `typecheck` green; `test` green **28/28**, 6 suites.
- **Audit:** 5 dev-only advisories, all vitest/vite/esbuild (1 critical vitest-UI, 1 high vite-fs-deny,
  3 moderate) — none reachable (no UI/dev server; Linux). Production deps (ajv, react, react-dom): 0.
  Breaking `vitest@4` fix still deferred (see PROGRESS). Added deps: react/react-dom (prod),
  @types/react(-dom) + @testing-library/react + happy-dom (dev).
- **Eval delta:** n/a (harness is M2).
- **Token spend:** loop-build — still not separately metered (instrument in M2); attended/supervised
  build session (manual-approve → bypass under human watch), well within the per-increment cap
  (≪ 30 turns). No unattended metered run → no dollar-ceiling figure to record this run.
- **Handoff:** M1 increment 1 green and committed. Next: M1 increment 2 (conversation state machine),
  then tag M1. HARD-GATE items (authoring `evals/`, judge calibration, provider/live-API) remain human-only.

## 2026-06-16 — M0 complete: scaffold green, tagged v0.0.1-m0
- **Increment:** Resolved the Node-toolchain blocker (Node 24.16.0 LTS at `/usr/local/bin`; pinned via
  `.nvmrc` + `engines.node >=24`; CI bumped to node 24). Built the M0 TS scaffold: four data models + ajv
  JSON-schema validators, the normalization layer (unit-bearing string parser, ADR-0006), a fixture
  `ComponentSearchProvider`, `LlmClient` + `MockLlmClient`, `ConversationModule` extraction, and the
  `Recommender` contract. Strengthened ADR-0006 with the realism method + concrete provider field names.
- **Gates (run, not assumed):** `lint` green (exit 0); `typecheck` green after fixing one test
  type-widening error (literal not narrowed to the enum); `test` green 21/21 across 4 suites; `npm ci` green.
- **Audit:** production deps (ajv) 0 vulnerabilities; 5 dev-only advisories in esbuild→vite→vitest
  (dev-server CORS + Deno RCE — neither affects CI/tests/runtime). Deferred the breaking `vitest@4`
  upgrade; recorded, not silenced.
- **Eval delta:** n/a (harness is M2).
- **Token spend:** loop-build (this run) — not separately metered yet; instrument in M1/M2.
- **Handoff:** M0 acceptance met and tagged `v0.0.1-m0`; rollback drill passed. Next: M1 thin
  end-to-end slice (see PROGRESS.md → Next).

## 2026-06-15 — M0 kickoff: realism check + contract instantiation
- **Increment:** Initialized the repo. Ran the M0 parametric-data realism check (3 providers, parallel
  research). Instantiated the durable contract + 12 ADRs.
- **Key finding:** All three distributor APIs (Octopart/Nexar, Digi-Key, Mouser) return parametric specs
  as a **sparse, generic attribute list of unit-bearing strings**, not typed numeric fields → `Part`
  carries `attributes: ParametricAttribute[]` + a normalization layer; sparsity is first-class.
  Distributor ToS prohibit persisting their data → the catalog is a **live query surface**, not an owned
  DB; fixtures are synthetic shape-replicas; the M4 live spike uses the Digi-Key sandbox. (ADR-0006.)
- **Eval delta:** n/a (harness not built until M2).
- **Token spend:** loop-build (this run) — not separately metered yet; instrument in the scaffold.
- **Handoff:** Next run scaffolds the TS project + CI and implements the four data models with
  validators (see PROGRESS.md → Next).
