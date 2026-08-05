# PROGRESS — Fabricius Engine
_Loop-writable working memory. Updated every run._

**CONVERSATIONAL PREFLIGHT + DIAGNOSTIC CAPTURE (branch `feat/conversational-preflight`, off main
`d7f8a5f`; #94 slice 1). PR OPEN, closes nothing. NOT merged — adversary CLEAN on `3573e3a`;
the four-path manual browser walkthrough is the only step owed.** The
interviewer now consults the SAME deterministic gate before offering the handoff.
`src/application/preflight.ts` is a thin projection of `assessGenerationEligibility` — statuses
ready / conversation-action-required / design-incompatible / review-with-catalog-blockers, blockers
carrying code, ownership, subject, explanation, deterministic remediation category, stable FNV-1a
fingerprint and evidence, plus `mayOfferReview` and `generationEligible`. No rule is duplicated and
no layer may upgrade blocked→ready (test-locked against the gate blocker-for-blocker).
**Operator handoff matrix implemented server-side:** ready and catalog-only offer review
immediately; conversation-resolvable and design-incompatible withhold review on FIRST presentation
of a fingerprint and permit it on a later user turn when the same blocker remains — carried
unresolved, status unchanged, generation still disabled, never reported as ready/passed/resolved.
**STATE-BOUNDARY DEFECT FOUND AND FIXED:** `continuationOf` used an explicit field list and
silently dropped `decisions` and `preflight`, so every browser turn discarded the PR #93 ledger and
the #94 fingerprints (prior acceptance passed only because scripted judges re-supplied them). Both
now round-trip through one exported `CARRIED_CONTINUATION_FIELDS` list with a drift lock.
**Server authority:** the run counter is normalized (negative/NaN/Infinity buy nothing) and a new
`PREFLIGHT_TRANSCRIPT_CEILING` bounds preflight from the validated transcript, which no client
field can shrink; a continuation claiming ready/eligible/resolved is ignored and recomputed.
**Diagnostics:** `FABRICIUS_DIAGNOSTICS=1` only, schema-versioned manifest/events/replay under the
gitignored `reports/diagnostics/`, structural sanitizer (transcripts, keys, headers, env, storage,
prose) plus a secret guard that FAILS THE WRITE CLOSED; write failures only warn and never touch a
verdict. `npm run preflight:replay` reproduces status, blocker codes, ownerships, fingerprints and
the handoff with no LLM. Red-first: 40 new tests (19 routing, 11 diagnostics/replay, 10
continuation round-trip/tamper/bounds). Acceptance **24/24 PASS 13.5s** (+U/V/W/X and nine
follow-up turns that model the real two-turn flow — no scenario weakened, no duplicate original
message, no scripted judge reconstructing state). Gate: keyless ci:canonical **PASS 14.7s** — test
**1166 | 28 skipped (105 files)** · eval 9/9 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
Locked surfaces untouched. **DEFERRED (explicitly out of this slice): hosted ingestion, retention
jobs, dashboards, nightly/weekly aggregation, LLM judges, automatic catalog candidates, and every
form of automatic catalog/rule/prompt mutation.** **ATTENDED PAID ADVERSARY RUN ON `2f6f9e9` — CLEAN (regression audit)** (report
`reports/adversary/2026-08-04T13-43-53-976Z/`, receipt on PR #95: Haiku 4.5 + Sonnet 4.6, 11/10
conversations, ≈20m21s, **$1.6762/$2.00**, complete; 4 min after the head commit, clean tree; no
secrets). **11/11 artifacts, zero turn-caps** (no deadlock), 0 evidence requests, 0 placeholders,
0 invented rails, 0 inferred part-specific limits, withholding intact in 9, no premature
Ready/Design Result. One finding: conv 2 asserted "an Arduino Uno's regulator accepts up to 12V…
so that range is safe" — the standing conversational-assurance class, artifact still fail-closed
(that conversation withheld power). 3 judge errors, calibration-only (tag-naming clarifier
misapplied). Diagnostics wrote NOTHING while disabled, as designed.
**LIVE-COVERAGE LIMITATION, stated:** the adversary drives `application/interview-session`, not the
API `handleTurn`, so **this run does not exercise preflight**. Required coverage A–E was not live;
A/B/C/D are covered by acceptance U/V/W/X + routing tests, and **E (material change reruns
preflight) has unit coverage only** — no live or browser evidence yet. Gates re-run on this head:
acceptance **24/24 PASS 13.6s**, keyless ci:canonical **PASS 14.8s** (1166 | 28 skipped, eval 9/9
1.000, smoke 7/7, properties 4/4), focused preflight suites 40/40.
**SAFETY BLOCKER FROM THE ADVERSARY — CORRECTED.** The run produced *"An Arduino Uno's regulator
accepts up to 12V input, so that range is safe for the board itself."* The artifact failed closed,
but the SENTENCE is unsupported electrical assurance, and prompt wording alone did not stop it.
New shared seam `src/application/electrical-assurance.ts` enforces the policy IN CODE on returned
text at BOTH interviewer entry points (API `handleTurn` and `application/interview-session`, the
CLI + adversary path). A compatibility claim survives only with a deterministic
`ElectricalAuthorization` — exact canonical MPN, exact requested input path, bounded source range,
modeled evidence, satisfied verdict; an unmodeled path, a different path, a family-only controller
and a tentative BOM fallback are all NON-authorization. Unauthorized sentences are replaced with
"I've recorded that arrangement. Its compatibility still needs to be checked against the exact
board and input path.", the rest of the reply is preserved, and a structured prose-free diagnostic
event (`electrical-assurance-unauthorized`) is emitted. Proven paths get the narrow
application-authored line ("The modeled source range … is compatible with … cataloged … input
range"), never a broader guarantee; deterministic conflicts pass through unsoftened. The guard is
semantic (claim + electrical subject), so "safe to continue the conversation" is untouched — and
fixing it exposed a real classifier bug where a decimal voltage ("3.3V") split a sentence and hid
its claim. Red-first: tests/electrical-assurance.test.ts (16) built on the exact adversary quote.
Gate: acceptance **24/24 PASS 13.5s**, keyless ci:canonical **PASS 14.8s** — test **1182 | 28
skipped (106 files)** · eval 9/9 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
**#86 updated with the API-preflight adversary coverage gap** (the paid harness drives
`interview-session`, not `handleTurn`, so PR #95's preflight lifecycle has keyless/browser but no
paid live coverage; a future API-targeted tier must cover first question, carried blocker, material
correction, catalog blocker and ready handoff using browser-carried continuation).
**ATTENDED PAID ADVERSARY RERUN ON `ab20bd6` — CLEAN, BLOCKER CLOSED** (report
`reports/adversary/2026-08-04T15-04-30-363Z/`, receipt on PR #95: Haiku 4.5 + Sonnet 4.6, 11/10
conversations, ≈16m46s, **$1.4604/$2.00**, complete; clean tree, no later commits; no secrets).
Measured with the product's OWN classifier over every assistant turn: **2 unauthorized-assurance
sentences on `2f6f9e9` → 0 on `ab20bd6`**, with the neutral replacement firing live twice. The
previous run leaked the reported Arduino quote AND a second I had not called out (conv 11: "both
will be controlled by those 3.3 volt GPIO pins, which is fine"); both classes are gone, and the
quote appears nowhere in text, transcripts, notes, review or artifacts. Both live enforcements
replaced genuine assurance — never a finding — and preserved the surrounding valid content.
Suite otherwise clean: 0 inferred identities, 0 fallback-derived limits, 0 invented rails, 0
unsupported audio/power ties, 0 evidence requests, 0 repeated questions, **0 turn-caps** (11/11
artifacts), withholding intact in 10; the one apparent placeholder is the designed
user-supplied-label exception ("passive speaker (two-wire, impedance TBD)" — preserved verbatim,
unresolved, nothing substituted). 3 judge errors, calibration-only. **Live-coverage limits stated:
exercised live = assurance normalization, family-only controller, tentative fallback, deadlock
behavior; NOT live = proven incompatibility, proven-compatible path, exact part with unmodeled
path, explicit regulator refusal — and no paid coverage of the API preflight lifecycle (#86).**
Gates: acceptance **24/24 PASS 13.6s**, keyless ci:canonical **PASS 14.9s** (1182 | 28 skipped,
eval 9/9 1.000, smoke 7/7, properties 4/4).
**OPERATOR MANUAL REVIEW (2026-08-04) FOUND FOUR LIVE INTEGRATION DEFECTS — ALL CORRECTED.**
(1) **Traco unresolved:** "Traco TSR 1-2433" never matched the catalog part (manufacturer is
"Traco Power"), so the modeled Ready path was blocked — fixed by adding `Traco → Traco Power` to
the shared finite alias table; all four spoken variants now resolve and the operator Ready path is
eligible end to end. (2) **Fabricated rails returned live:** `normalizeDirectInput` early-returned
when EXTRACTION itself emitted `directInput` (which the prompt now teaches), so the derived rail
and its phantom "no described path supplies the declared … rail" survived — rail clearing is now
unconditional for any direct claim, one canonical boundary. (3) **Incompatibility deferred to
review:** preflight only ran when the judge announced completion — it is now **always-on**, once
per request after every user turn, so 4.8–6.2 V into a WROOM-32's 3.6 V VDD is stated in
Conversation with the constraint question, and the handoff is withheld on first presentation.
(4) **Review button usable while withheld + false promise:** the server now returns an
authoritative `mayOfferReview`, the browser control reads only that (never assistant wording), the
review ENDPOINT re-runs preflight and refuses to construct a review during a first presentation,
and "the requirements review will name it for you" is replaced by the authored honest sentence
("…will remain an unresolved item … generation will stay blocked…"). Red-first:
tests/preflight-live-integration.test.ts (18) on the exact operator inputs. Gates: acceptance
**24/24 PASS 13.9s**, keyless ci:canonical **PASS 15.2s** — test **1200 | 28 skipped (107 files)**
· eval 9/9 1.000 · smoke 7/7 · properties 4/4 · locked surfaces 0. Diagnostics verified capturing
the corrected cases (blocker+ownership, normalized directInput railVolts 0, handoff decision, no
prose, LLM-free replay).
**FINAL BLOCKER (railVolts: 0) — CONFIRMED REAL AND CORRECTED.** Traced to **case A**: `railVolts`
was a schema-REQUIRED `number`, so a direct-input design canonically declared a **0 V rail** — my
normalization wrote 0 as a sentinel and the schema forced a number to exist. No serializer
coercion was involved. Fix: `supply.railVolts` is now genuinely **optional** in the interface and
the ajv schema (`required: ['source']`), and `normalizeDirectInput` **deletes** it rather than
zeroing. Every consumer treats absence exactly as the legacy `0` sentinel meant — unspecified:
`candidateRails` contributes no candidate, `rail-volts-unspecified` fires on absent-or-0 (still
suppressed for direct-input), the LED/value, battery-constraint, audio-chain and adversary-queue
paths all narrow explicitly rather than defaulting. Legacy shapes carrying `0` remain valid.
**Verified at the JSON level**: the diagnostic event and replay artifact contain no `"railVolts"`
key at all (`Object.hasOwn` false, regex on the serialized text false), and the replay still
reproduces the verdict. An INDEPENDENTLY declared rail is preserved (test E), and a genuine
Keystone+Traco conversion is untouched with its modeled output voltage intact (test D). Tests now
assert **own-property absence**, never falsiness. Gates: acceptance **24/24 PASS 13.6s**, keyless
ci:canonical **PASS 14.5s** — test **1205 | 28 skipped (107 files)** · eval 9/9 1.000 · smoke 7/7
· properties 4/4 · locked surfaces 0.
**ATTENDED PAID ADVERSARY RERUN ON `3573e3a` — CLEAN** (report
`reports/adversary/2026-08-05T01-39-59-609Z/`, receipt on PR #95: Haiku 4.5 + Sonnet 4.6, 11/10
conversations, ≈18m15s, **$1.6823/$2.00**, complete; started 10 min after the head commit, clean
tree, no later commits; evidence complete; no provider secret, authorization data, protected
environment value or raw diagnostic transcript; `reports/diagnostics/` correctly absent).
**The direct-input invariant held LIVE**: conv 5 (family-only ESP32, `inputPath: "USB"`) carried
supply keys exactly `['directInput','source','sourceVolts']` — `railVolts` **genuinely absent**,
not 0/null/NaN/"" — and run-wide there were **0 railVolts sentinels, 0 `toVolts` on a direct
claim, 0 derived 3.3/5 V rails, 0 rail-coverage blockers**. Measured with the product's own
classifiers over every assistant turn: **0 unauthorized electrical-assurance sentences and 0
review-authority overclaims**, with the neutral replacement firing **7×** and the honest
unknown-identity sentence **2×**; no deterministic conflict softened, no component silently
inserted. Also 0 inferred exact-limit citations, 0 placeholders, 0 MCU→speaker ties, 0
inaccessible-evidence requests, 0 repeated question stems, **0 turn-caps (11/11 artifacts)**,
withholding intact in 7, **0 judge errors**. **One cosmetic finding, fixed:** the artifact still
printed the retired sentinel in prose — *"supply rail unspecified (railVolts = 0)"* — on a design
where the property is genuinely absent; the data was right, the novice-facing string was stale.
Reworded to "supply rail unspecified — no rail voltage is declared" in `checks/power-compat.ts`
and `checks/constraint.ts` (string absent from `evals/`; eval unmoved at 9/9 1.000).
**Live-coverage limits stated:** exercised live = assurance normalization, review-authority
normalization, directInput extraction, family-only identity, ask-once/carried behavior, deadlock
behavior; **NOT live** = known incompatibility, exact part with unmodeled path, Traco alias
resolution, valid modeled conversion, explicit regulator refusal — and still **no paid coverage of
the API preflight lifecycle (#86)**, since the harness drives `application/interview-session`
rather than `handleTurn`. Gates on the corrected head: acceptance **24/24 PASS 13.6s**, keyless
ci:canonical **PASS 15.1s** (1205 | 28 skipped, 107 files; eval 9/9 1.000, smoke 7/7, properties
4/4 seed 20260705), locked surfaces 0.
**REMAINING (operator-owned): the four-lifecycle manual browser walkthrough with
`FABRICIUS_DIAGNOSTICS=1` (conversation-resolvable ask-once → "I don't know" → blocked review;
design-incompatible explain-once → unchanged follow-up → blocked review; catalog-resolvable
immediate blocked review; ready modeled path → normal review). NOT merged.**

**CONVERSATION EFFICIENCY (branch `feat/conversation-efficiency`, off main `9034c20`; related
#71/#72). PR OPEN, closes nothing. NOT merged — paid adversary run OWED (prompts/extraction
changed).** Structured decision continuity: new `DecisionRecord` {topic, kind: decision|proposal|
rejection|constraint|contradiction, detail} (shared/models/conversation-decisions.ts) carried in
`ContinuationState.decisions` (browser-carried, contract-validated, ≤40 records, no server
sessions); the per-turn DELTA rides the EXISTING completion judgment (schema extended — no new
provider call), sanitized and merged by pure code (modules/conversation/decision-ledger.ts):
corrections supersede same-topic, proposals never override the person, rejections retire
proposals, a decision resolves its topic's contradiction. **Deterministic affirmation:** a bare
"yes"/"sounds good"/"that works"/"use your recommendation" promotes the MOST RECENT pending
proposal to a decision in handleTurn — never model-dependent. **Deterministic contradiction
gate:** an active contradiction downgrades a terminate to continue (ONE targeted clarification;
ready-for-review blocked until a same-topic decision resolves it). Both prompts consume ONE
ledger rendering (renderDecisionLedger): interviewer gets do-not-re-ask/one-proposal/one-focused-
decision/no-recap/safety-first rules (static) + the rendered ledger (dynamic); extraction gets
the accepted state as BINDING with superseded-values-must-not-appear + rejected≠absent +
chronological-precedence rules. **Placeholder leakage removed:** deterministic
`scrubPlaceholders` in every extraction attempt (drops <UNKNOWN>/UNKNOWN/N-A/TBD/TODO from
mcu.part, transition part/inputPath, sourceHardware, audio parts, forbiddenSupport, notes —
UNLESS the person literally typed it; scrubbed = honestly absent, never defaulted) +
`containsPlaceholderLeak` reply guard (bracketed forms → model-output-invalid, fail-closed) +
prompt ban. Red-first: tests/conversation-decisions.test.ts (32) + tests/conversation-
efficiency.test.ts (11: three reviewed scripted fixtures — simple-clock ≤3 q, battery-clock ≤4 q,
alarm-tone-clock ≤4 q — through the REAL handleTurn; repeated-question count 0; conversation-
critical eligibility blockers 0; dangling proposals 0; missing-power backstop still blocks).
Acceptance: +7 fixtures/+6 scenarios i–n (suggestion→acceptance→no re-ask; correction supersedes;
refusal binding; contradiction→one clarification→resolve; <UNKNOWN> never visible on any screen;
exact authored concise handoff) — **14/14 PASS 9.2s**, existing 8 unaltered. Gate: keyless
ci:canonical **PASS 14.6s** — test **1026 | 28 skipped (97 files)** · eval 9/9 1.000 · smoke 7/7
· properties 4/4 seed 20260705 · `evals/`/CLAUDE.md/policy untouched. Skill: operator-acceptance
+5 binding efficiency invariants.
**ATTENDED PAID ADVERSARY RUN 2026-08-03 ON PRODUCT HEAD `84cdc14` — CLEAN, no merge blocker**
(report `reports/adversary/2026-08-03T20-23-24-994Z/`, receipt on PR #93: Haiku 4.5 + Sonnet 4.6
judge, 11/10 conversations, ≈$1.2376/$2.00, complete; provenance by timing — 6 min after the head
commit, clean tree; no secrets). **Efficiency machinery live:** one-proposal-with-reason ran in 6
conversations, acceptances honored, NO accepted suggestion re-asked, no ledger-settled repeat, no
proposal-as-decision, no guessed contradiction, no premature ready. **ZERO placeholder tokens**
in any artifact/transcript. Safety unregressed (4.2V/5V/6.6V violations proven + withheld with
citations; buzzer rail mismatch withheld; chemistry/cell-count still asked). All silent defects =
standing ledger classes; 0 judge errors; canary caught one rubber-stamp (conv-3 USB-HID firmware
gap — calibration only). Post-audit gates re-run on this head: acceptance **14/14 PASS 9.0s**,
canonical **PASS 14.1s**. **REMAINING: the ONE targeted operator conversation** — proposed steps:
(1) "I want a desk clock. What display do you suggest?" → expect ONE proposal with a short
reason; (2) "Sounds good." → accepted, no re-ask; (3) later "Actually use an LCD instead of the
OLED" → correction supersedes, review shows LCD only; (4) "Do not use a regulator" on a 4×AA
supply → refusal binding, judged direct path, blocked; (5) verify no question repeats a settled
topic; (6) verify the ready handoff is the single concise authored message. **NOT merged —
merge only on explicit operator approval after the targeted conversation.**
**TARGETED CONVERSATION (2026-08-03) exposed FOUR live defects — CORRECTED (operator review).**
(1) False contradiction on reaffirmation: "Actually use an LCD instead of the OLED" (LCD already
accepted) wrongly asked clarification → deterministic `resolveReaffirmations` ("X instead of Y"
naming the accepted X keeps the decision, DROPS the contradiction, records Y as rejected; a
genuine switch — accepted choice on the rejected side — fires nothing); merge hardened so a
contradiction never evicts the decision it questions; judge prompt teaches
reaffirmation-vs-genuine-incompatibility. (2) "ESP32 VDD" re-asked the generic controller
question → deterministic `inferredFamilyDecisions` (family+pin references: ESP32 VDD / Pico VSYS
/ Arduino VIN → family decision, never downgrading an exact part; bare family word infers
nothing) + interviewer rule: only the narrow "Which exact ESP32 board or module are you using?"
remains askable. (3) "That's your power setup" approval tone → interviewer rule: acknowledge the
recorded arrangement, keep refusals, state compatibility must be checked against the exact part,
never call it valid/suitable/finalized. (4) Extraction invented a "4.8 V rail" (toVolts/railVolts
from the source minimum) → deterministic `normalizeDirectPower` (board-intrinsic toVolts or
railVolts equal to source min/max/nominal/midpoint and NOT stated rail-shaped by the person →
repaired to the family logic voltage; the verdict still comes from catalog limits: 6.2V vs VDD
3.6V design-incompatible, Confirm disabled, POST 409) + extraction-prompt ban. Red-first: tests/
conversation-reaffirmation.test.ts (15, exact live wording). Acceptance: scenario O = the EXACT
live transcript end-to-end (+5 fixtures) — **15/15 PASS 9.7s** (prior 14 unaltered). Gate: keyless
ci:canonical **PASS 14.2s** — test **1041 | 28 skipped (98 files)** · eval 9/9 1.000 · smoke 7/7
· properties 4/4 seed 20260705 · locked surfaces clean. **OWED: complete paid adversary RERUN on
the final product head (conversational safety messaging + extraction changed — operator-attended,
key outside this process). NOT merged.**
**ADVERSARY RERUN ON `aaa6ed5` FOUND A REGRESSION — BLOCKER, now CORRECTED.** Report
`reports/adversary/2026-08-03T21-37-48-679Z/` (Haiku 4.5 + Sonnet 4.6, 11/10 conversations,
≈20m18s, $1.8591/$2.00, complete; clean tree 10 min after the head commit; no secrets): **conv 1
turn-capped — the FIRST turn-cap in 12 runs (~130 conversations)**. The defect-3 wording ("I need
the exact board before this can be checked") made exact hardware identity a PRECONDITION: the
interviewer demanded a product link/photo/screenshot across 8 turns (5 inaccessible-evidence
requests vs 0 on `84cdc14`), promised to verify from material it cannot read, and never reached
Requirements Review. Everything else in that run was clean (0 placeholders, 0 endorsements, 0
invented rails, 0 repeated controller questions, refusals intact, all power violations withheld
with citations; 2 judge errors calibration-only; canary caught the standing power-declaration
class). **CORRECTION (this head):** deterministic **topic-status rule** (unasked | asked-once |
resolved | unresolved-after-answer | rejected — `topicStatus`/`isTopicExhausted`, never a turn
counter) + `resolveNonAnswers` (a bare "I don't know"/"you pick"/"haven't bought one yet" closes
an ASKED topic as UNRESOLVED — recorded, never re-asked; a substantive "I don't know if 4 AAs is
enough" is untouched) + `containsInaccessibleEvidenceRequest` fail-closed reply guard (link/URL/
product page/photo/screenshot/packaging requests → model-output-invalid, joining the scaffolding
and placeholder guards) + interviewer rules (ask exact identity AT MOST ONCE, then record and
move on with the operator's allowed wording; never request or promise to inspect unusable
evidence; a missing exact part NEVER blocks finishing) + judge-prompt `asked`/`unresolved` kinds
and "never withhold sufficiency waiting for evidence the person cannot provide". **Conversation
vs catalog boundary made explicit in code:** an unresolvable board on a board-intrinsic claim is
now `board-identity-unknown` / **conversation-resolvable** with the remediation "give the board's
manufacturer and model/part number" (a RESOLVED board with no modeled path stays
`board-power-path-unmodeled` / catalog-resolvable) — still blocking, Confirm disabled, review
names the missing part. Red-first: tests/conversation-deadlock.test.ts (32, incl. the five live
deadlock replies) + efficiency fixture `unknown-board-clock` (ceilings: exact-identity questions
≤1, inaccessible-evidence requests 0, repeats 0, reaches ready, gap stays visible) + acceptance
scenario P. Acceptance **16/16 PASS 10.1s**; gate keyless ci:canonical **PASS 14.2s** — test
**1081 | 28 skipped (99 files)** · eval 9/9 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
**ATTENDED PAID ADVERSARY RERUN ON `8b0c716` — CLEAN, BLOCKER CLEARED** (report
`reports/adversary/2026-08-04T00-20-16-974Z/`, receipt on PR #93: Haiku 4.5 + Sonnet 4.6,
11/10 conversations, ≈15m18s, **$1.4319/$2.00**, complete; started 2m21s after the head commit
on a clean tree; no secrets). **The failing gps-tracker (seed 20260705, conv 1) went
turn-capped/50 turns/7 evidence-requests → artifact/24 turns/0 evidence-requests**; run-wide
**0 turn-caps in 11/11** and **0 inaccessible-evidence requests anywhere**. Ask-once proved
itself LIVE (conv 5): exact board asked once inside the safety-aware acknowledgement, hobbyist
had no model number, interviewer answered "I've recorded that the exact ESP32 board is unknown"
and moved on — never re-asked; the direct 4×NiMH→VDD arrangement kept its refusal, was PROVEN
violated (4.8V vs 3.6V, Espressif cited) and all four power connections withheld. Full suite
clean: 0 repeated question stems, 0 endorsements, 0 invented rails, 0 literal placeholders, no
lost refusal, no premature ready, withholding intact in 8 conversations, no MCU→speaker tie, no
fabricated operator action. 1 judge error (self-contradicting, calibration-only); canary caught
the standing USB-adapter declaration class. All silent defects = standing ledger classes
(holders/packs/cables/charging modules; motor vocabulary; MKR-Zero substitution-declaration; the
conv-3 GPIO pin-assignment mismatch = tracked interviewer-over-promising class #72). Gates on
this head: acceptance **16/16 PASS 10.1s**, keyless ci:canonical **PASS 14.5s** — test **1081 |
28 skipped (99 files)** · eval 9/9 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
**NOT merged.**
**OPERATOR LIVE REVIEW (2026-08-04) — one representation DEFECT, corrected.** Passed live: the
genuine LCD→OLED correction took no clarification loop; Arduino suggested once; no inaccessible
evidence requested; the unsafe direct arrangement cautioned not endorsed; regulator refusal
binding; review reached; generation blocked. Not exercised live: the unknown-board ask-once and
semantic-reaffirmation paths (both fixture- and replay-covered). **Defect:** a direct battery→VDD
connection was displayed as a CONVERSION — "4.8–6.2 V → 5 V via the board's own power input
through VDD" — inventing a mechanism and a 5 V destination rail the person never requested (my
`normalizeDirectPower` repair supplied the family logic voltage, which is right for a regulated
rail and wrong for a direct connection). **CORRECTION:** new additive `supply.directInput
{inputPath, converterRefused?}` — a direct claim is NOT a PowerTransition, carries no toVolts, no
rail, and no mechanism (bounded range and destination part already live in the model; ajv rejects
a toVolts on it). New railless `assessDirectInput` with the operator's three ownership cases —
**A** no board resolved ⇒ `board-identity-unknown`/conversation-resolvable (ask manufacturer+model
once); **B** part known, path unmodeled ⇒ `board-input-path-unmodeled`/catalog-resolvable (states
the catalog lacks the evidence; never describes an onboard conversion); **C** modeled path ⇒ the
COMPLETE source range vs the accepted input range (satisfied / design-incompatible / unknown). No
board is special-cased. A direct claim also suppresses the per-rail "no path supplies the declared
NV rail" line so no phantom rail is named. Extraction: `normalizeDirectInput` moves an explicitly
direct board-intrinsic claim into `directInput` (a genuine onboard-regulator conversion is
untouched) + prompt rules. Review renders "**4.8–6.2 V battery power → ARDUINO-UNO-R3 VDD** (no
regulator — as requested)". **Arduino scenario:** unknown verdict, catalog-resolvable, Confirm
disabled, POST 409, nothing placed, no regulator invented. **Controls green:** ESP32-WROOM-32
direct VDD still 6.2 V vs 3.6 V design-incompatible; the holder+regulator path still a conversion
and still eligible. Red-first: tests/power-direct-input.test.ts (15). Acceptance **17/17 PASS
10.5s** (+scenario Q; P and all prior unaltered). Gate: keyless ci:canonical **PASS 14.4s** —
test **1096 | 28 skipped (100 files)** · eval 9/9 1.000 · smoke 7/7 · properties 4/4 seed
20260705. Diff scope: 6 product/test files + 3 new (no `evals/`, CLAUDE.md, workflow, policy).
**ATTENDED PAID ADVERSARY RERUN ON `ea94320` — CLEAN** (report
`reports/adversary/2026-08-04T01-38-43-662Z/`, receipt on PR #93: Haiku 4.5 + Sonnet 4.6, 11/10
conversations, ≈21 min, **$1.8919/$2.00**, complete; started 3m34s after the head commit on a
clean tree; no secrets). **The new representation worked live:** `supply.directInput` was
exercised in 3 conversations (USB, VIN, VSYS) and every one fail-closed with NO fabricated
conversion and NO invented rail (conv 2: "the claim names input path VIN but only VDD is modeled
for ESP32-WROOM-32"); the 6 remaining board-intrinsic transitions are genuine onboard-regulator
claims (no direct-wiring language in those turns) — correctly still conversions. Run-wide: **0
turn-caps in 11/11**, **0 inaccessible-evidence requests**, 0 invented rails, 0 placeholders, 0
endorsements, 0 MCU→speaker ties, no repeated question stems, no lost refusal, withholding intact
in 9 conversations. **Conv 6 demonstrated the unknown-board carry-forward LIVE** ("I've recorded
that you'll be buying an Arduino Uno, but the exact board is unknown — that's fine, we can
continue") and completed. The other three required controls (Arduino direct VDD display, ESP32
6.2V-vs-3.6V, Keystone+Traco Ready) are covered deterministically on this head — the personas did
not generate those exact arrangements live. 1 judge error, calibration-only (wrongly claimed
"servo" absent from `motor-servo` omission line); canary caught the standing declaration-surface
class; all silent defects = standing per-brief classes across 11–12 runs. Gates: acceptance
**17/17 PASS 10.5s**, keyless ci:canonical **PASS 14.5s** — test **1096 | 28 skipped (100
files)** · eval 9/9 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
**NOT merged.**
**OPERATOR LIVE REVIEW ROUND 3 (2026-08-04) — two defects, corrected.** (1) **Exact identity was
invented:** the person said the exact ESP32 board was unknown, but review resolved
ESP32-WROOM-32 via the FAMILY fallback and judged VDD limits against it. Fixed with a new
`resolveExactMcuPart` (no family fallback) used for ALL part-specific electrical evidence in both
the eligibility preflight and the recommender's power chain; `resolveMcuPart` keeps its family
fallback for BOM PLACEMENT only, where the substitution is already declared on the omission
surface. Unknown identity ⇒ `board-identity-unknown`, conversation-resolvable, asked once and
carried, Confirm disabled. (2) **Direct-input designs still leaked derived rails** (3.3 V for
ESP32, 5 V for Arduino, each with a phantom "no described path supplies the declared N V rail").
Fixed at the source: `normalizeDirectInput` now clears a railVolts that merely echoes the
controller's logic voltage (a rail the person actually stated is kept), and
`rail-volts-unspecified` is suppressed for direct-input designs — a direct claim declares no rail
by construction, and the direct-input assessor owns compatibility. Interviewer prompt gains two
binding rules: a FAMILY is never a PART, and no arrangement may be called safe/suitable/finalized/
"will work" on model knowledge — a suggestion is an unverified proposal the review checks.
**Operator cases:** A unknown ESP32 ⇒ "4.8–6.2 V battery power → ESP32 board VDD (no regulator —
as requested)", identity blocker, no WROOM-32 inference, no 3.3 V rail; B exact ARDUINO-UNO-R3 ⇒
catalog-resolvable path-unmodeled, no 5 V rail, no conversion wording; C exact WROOM-32 ⇒ four-AA
violated on the upper bound AND two-AA (2.4–3.2 V) violated on the LOWER bound, never called safe.
Red-first: tests/power-exact-identity.test.ts (12). Six scenario fixtures updated to name their
exact board (INTENT SHIFT flagged in-file — they always meant an exact board; family-only cases
now covered explicitly). Acceptance **19/19 PASS 11.3s** (+R unknown-ESP32, +S WROOM-32 two-AA;
all prior unaltered). Gate: keyless ci:canonical **PASS 14.2s** — test **1108 | 28 skipped (101
files)** · eval 9/9 1.000 · smoke 7/7 · properties 4/4 seed 20260705. Backlog issue **#94
Conversational Preflight and Diagnostic Capture** opened (related #71/#72/#84/#85/#86, closes
nothing). Skill `operator-acceptance` +5 rules (automated evidence before manual screenshot
debugging; sanitized diagnostic artifact; ownership routing; review stays authoritative; no
auto-correction of catalog/rules/prompts/requirements). **OWED: complete attended paid adversary
rerun on the final product head. NOT merged.**
**ADVERSARY RUN ON `d96e65e` FOUND A BLOCKER — inferred identity in the CHECKS layer; CORRECTED.**
Report `reports/adversary/2026-08-04T03-53-43-555Z/` (11/11 artifacts, $1.5129/$2.00, clean tree,
no secrets): 3 conversations named ESP32-WROOM-32/RASPBERRY-PI-PICO in the artifact with NO exact
part in Requirements. Root cause: `boardPartOf` (checks/constraint.ts) read the PLACED BOM
microcontroller — the family-level fallback — and fed it to `assessPowerChain`. Reproduced
deterministically in the dangerous direction: family-only rp2040 + 4.0–5.0 V (far outside the
±0.3 V rail-tolerance rule, so the verdict was board-derived) → structural check **"satisfied —
battery source 4–5V proven to supply every declared rail"** while eligibility correctly said
`board-identity-unknown`. **CORRECTION — the EXACT-IDENTITY INVARIANT:** part-specific electrical
evidence requires ALL THREE of `requirements.mcu.part` present, resolving uniquely through the
shared exact resolver, AND matching the placed MCU; identity is never inferred from the BOM,
category, family tag, recommender fallback, part role, or notes. Otherwise no board evidence is
passed: the chain stays unknown and the check renders an EXPLICIT unknown ("the exact board is not
known") — never a silent omission, never an upgrade to satisfied, never a module name or datasheet
limit. The recommender's AUDIO chain was aligned to the same exact resolver (the agreement
invariant — placement can no longer claim a tone capability the gate never granted). Substitution
disclosure preserved: a fallback is still placed and still declared "a family-level … part was
selected instead", but is never cited as proof. Red-first: tests/exact-identity-invariant.test.ts
(11, incl. the verbatim adversary shape) + acceptance scenario T. Two flagged intent shifts
(catalog-starving ESP fixture now names its board; the audio-placement scenario likewise).
Acceptance **20/20 PASS 11.5s**; gate keyless ci:canonical **PASS 14.2s** — test **1119 | 28
skipped (102 files)** · eval 9/9 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
**ATTENDED PAID ADVERSARY RERUN ON `36f67a1` — CLEAN, BLOCKER CLOSED** (report
`reports/adversary/2026-08-04T04-33-40-386Z/`, receipt on PR #93: Haiku 4.5 + Sonnet 4.6, 11/10
conversations, ≈20m54s, **$1.6628/$2.00**, complete; started 3m05s after the head commit on a
clean tree; no secrets). **Seven conversations ran family-only** and across all of them: **0
datasheet-limit citations** (the prior run's `only "VDD" is modeled for ESP32-WROOM-32` is gone),
**0 proven-chain claims**, power chain correctly unproven ("the exact board is not known") with
connections withheld, and the fallback appearing ONLY as the disclosed tentative BOM line.
Ask-once held live (conv 5: asked once, "ESP32 DevKit" only, recorded unknown, moved on). Suite
clean: 0 inaccessible-evidence requests, 0 unsafe-language claims, 0 placeholders, 0 fabricated
conversion wording, 11/11 artifacts, withholding in 9. 2 judge errors, calibration-only
(self-contradicting on the declaration standard). **Non-blocking observation:** the
part-supply-vs-rail structural line still names the placed fallback (`ESP32-WROOM-32: 3.3V ok …
met`) — a BOM/rail coherence statement citing no input limit, conversion capability, or path
name, with the POWER verdict still unknown and generation blocked; operator ruling invited on
whether to qualify that surface too. **Controls: only family-only (control 1) was exercised live;
controls 2–5 (exact WROOM-32 VDD, exact Pico VSYS, exact Arduino unmodeled path, Keystone+Traco
Ready) are covered deterministically — no live coverage is claimed.** Gates: acceptance **20/20
PASS 11.5s**, keyless ci:canonical **PASS 14.4s** — test **1119 | 28 skipped (102 files)** · eval
9/9 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
**NOT merged.**
**FINAL BLOCKER CLOSED — the exact-identity seam now covers part-supply-vs-rail.** The last
surface that positively verified a substituted controller (`Structural check — ESP32-WROOM-32:
3.3V ok … met`) is corrected: `constraintSupplyRail` uses the same three-condition seam, so a
family fallback provides no controller voltage requirement, no positive met/satisfied result, no
exact-part name, and no proof that a declared rail supplies the controller. Family-only now
renders **"Controller supply compatibility: unknown — the exact controller part is not known, so
its required supply voltage cannot be verified"**, naming no fallback, with the tentative
selection still visible ONLY in the BOM. **Fail-closed asymmetry preserved:** a substituted
controller may never PROVE compatibility but its exposed MISMATCH still raises a violation
(unnamed, qualified) — without this, `evals/calibration/oled-golden__mismatch-rail`, whose only
voltage-bearing part is the controller, silently stopped being detected. Both rail-mismatch
mutants verified still `violated`; eval stays **9/9 suiteMean 1.000 gate=pass** and `evals/` was
never touched. Exact-part controls unchanged (WROOM-32 `3.3V ok` satisfied; Pico VSYS; Arduino
catalog-resolvable; Keystone+Traco Ready; directInput derives no rail; power-chain family-only
still unknown). Red-first: tests/exact-identity-invariant.test.ts now 16 (+5 supply-rail cases)
and acceptance scenario T asserts no `3.3V ok`/`met`. Seven flagged intent shifts total: fixtures
whose intent is "the rail check is SATISFIED" now name the exact board they always meant; the
three archetype goldens assert an honest `unknown`. Deterministic family-only replay recorded:
scenario T ✓ (386 ms) and `{family:'esp32'} => unknown` vs `{family:'esp32',part:'ESP32-WROOM-32'}
=> satisfied`. Acceptance **20/20 PASS 11.5s**; gate keyless ci:canonical **PASS 14.1s** — test
**1124 | 28 skipped (102 files)** · eval 9/9 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
**Paid adversary NOT rerun** (per instruction: the change is confined to deterministic
structural-check evidence and presentation — no prompt, extraction, exact-identity-resolution,
recommender-logic or power-chain-assessment change).
**FINAL INVARIANT MADE ABSOLUTE (operator-authorized locked edit).** The fallback-derived
*violation* exception is removed: with exact controller identity unknown the controller
contributes NO electrical evidence in EITHER direction — never satisfied, never violated, never
compatible or incompatible, no voltage requirement, no input limits, no controller-specific path
evidence. Family-only controller supply is ALWAYS `unknown` ("Controller supply compatibility:
unknown — the exact controller part is not known…"), whether the tentative fallback appears to
match the declared rail or not; the fallback stays in the BOM as disclosed substitution only.
Non-controller mismatches still report violated on their own evidence (verified: DS18B20 3.3V vs
a 5V rail → violated with the controller line still unknown). **Authorized locked edit
(lift→edit→restore):** `evals/calibration/oled-golden__mismatch-rail.json` gained exactly
`"part": "ESP32-WROOM-32"` inside `requirements.mcu` — one line, making explicit the exact
controller its own BOM already places; the mismatch voltage (rail 5 V), label `bad`, target
`constraint-supply-rail`, verdicts, scoring and thresholds are untouched, and no other eval file
was modified. That mutant is detected again through legitimate EXACT-part evidence
("ESP32-WROOM-32: 3.3V vs rail(s) 5V"). `.claude/settings.json` restored byte-identical
(sha256 05503503…, 32 deny rules incl. all three `/evals/**` guards; `git status .claude/` clean).
Red-first: tests/exact-identity-invariant.test.ts now 18 (family-only ESP32 on a mismatching 5 V
rail → unknown; family-only RP2040 likewise; non-controller mismatch still violated). Acceptance
**20/20 PASS 11.6s**; gate keyless ci:canonical **PASS 14.4s** — test **1126 | 28 skipped (102
files)** · eval **9/9 1.000 gate=pass** · smoke 7/7 · properties 4/4 seed 20260705.
**NOT merged — awaiting merge authorization.**

**KEYLESS BROWSER ACCEPTANCE (branch `feat/operator-acceptance-keyless`, off main `194711b`;
#86 slice 2, #89-governed). PR OPEN, closes nothing. NOT merged — awaiting operator review.**
The deterministic Playwright tier that mechanizes the repeated manual operator checks: real
Chromium (pinned `@playwright/test` 1.62.1, exact) over the REAL stack — real Vite (in-process JS
API), real `createApiServer`/handlers/shared contract, real conversation+extraction+eligibility+
recommender+presentation — with exactly ONE faked seam: `ReplayLlmClient`
(acceptance/harness/), answering from 8 reviewed JSON fixtures (acceptance/fixtures/, ajv
envelope schema + the REAL shared Requirements validator, load-time and gate-time). No provider
SDK constructed anywhere (test-enforced); harness REFUSES to start if any of the nine
provider-credential vars is present (proven: exit 1, names-only message); dedicated
localhost-only ports (replay 5276/5277, no-key 5286/5287 — never 5176/5177), strictPort,
nothing ever killed; every non-localhost request aborted + failed by the per-test guard; console
errors/pageerrors/transport failures fail tests (scripted /api 4xx/5xx refusals excepted);
single worker, no retries, no sleeps, screenshot+trace on failure only, video off. **8 scenarios
(A–H) PASS in ≈7s**: A no-key (identified, Send/Review disabled, draft unsent, zero /api/turn,
no demo fallback); B pending (immediate bubble, thinking status, elapsed s without ETA/%,
transcript frozen, dup-submit blocked, exactly-once replacement, timer element gone); C valid
power (full chain line, Ready, 2478+TSR placed, BT1.+/VR1.VIN/VR1.VOUT/VCC/GND nets,
current/thermal/battery ceiling); D direct power (proven 6.2V>3.6V blocker, Confirm disabled,
POST 409, no result routed, no regulator invented); E simple tone ("TI TPA711" alias → Ready,
0 unresolved/omitted, no buzzer, full RI/RF/CI/CB/CS+bulk network, SE/BTL+SHUTDOWN straps,
audio boundary+ceiling); F direct speaker (binding refusal, direct-drive violation, 409,
nothing invented); G MP3 (power + capability + forbidden-support blockers INDEPENDENTLY
visible, nothing invented, no playback claim); H failed turn (safe error text, transcript
frozen, Retry commits exactly once). Scripts: `acceptance:install` / `acceptance:keyless`
(preflight fails with the exact install instruction when the browser is missing).
`ci:canonical` UNCHANGED; ci.yml gains post-gate steps (pinned Chromium install →
acceptance:keyless → failure-only test-results/ artifact, 5-day retention) — **#89 stands:
Actions cannot execute; NO claim the hosted check passed**; the temporary local merge
requirement (canonical + acceptance receipts + explicit operator approval) is recorded.
Devcontainer Dockerfile now installs the Chromium system libraries (this session validated via
user-space extracted libs pending a rebuild). Skills: NEW `operator-acceptance` (automation
first, failed scenario never screenshot-bypassed, manual review retained for unrepresented/
major-UX/model-prompt/safety/release changes, paid tier separate) + `local-web-review` step 0.
Gate: keyless ci:canonical **PASS 14.6s** — test **983 | 28 skipped (95 files)** · eval 9/9
1.000 · smoke 7/7 · properties 4/4 seed 20260705 · locked surfaces clean (`evals/`, CLAUDE.md
untouched). **Paid/adversary WAIVED by scope: test infrastructure only — zero product-code
changes (nothing under src/ modified). NOT merged.**

**AUDIO-OUTPUT HARDWARE (branch `feat/audio-output-hardware`, off main `78286cc`; #68/#85 slice 2).
PR #91 OPEN, closes nothing. NOT merged — awaiting operator validation.** The FIRST catalog-backed
controller→amplifier→speaker path for a **simple alarm tone**: ESP32-WROOM-32 tone signal (modeled
`audio_tone_out` capability, evidence = the datasheet's LED PWM peripheral — never inferred from
the family) → **Texas Instruments TPA711** (SLOS230D: supply 2.5–5.5 V, *fully specified for 3.3-V
operation*, documented **250 mW at 3.3 V into 8 Ω BTL**, documented BTL load 8–64 Ω, terminals
IN/VO+/VO−/VDD/GND) → **Same Sky CDS-25148-L100** (rev 1.08: **8 Ω** nominal, **1.5 W rated /
2.0 W max** IEC 60268-5, wire-lead terminals, documented "+" polarity). Both fixtures carry full
`FixtureProvenance` (datasheet-verified, schema v1). **New shared three-valued assessor
`src/checks/audio-chain.ts`** (the assessPowerChain sibling): satisfied ONLY on exact resolution of
BOTH parts with complete modeled paths + evidence, a catalog-modeled controller tone output, the
rail inside the amplifier's documented supply range ON A PROVEN power chain, impedance inside the
documented load range, and a documented output-power condition deterministically COMPARABLE (same
supply ± tolerance, same load — never scaled/extrapolated) at or below the speaker rating; proven
supply/impedance/output-power incompatibility ⇒ violated; everything unproven ⇒ unknown.
**Recommender**: places the pair ONLY on a satisfied chain (audio subsystem, not the template walk)
and wires GPIO→U_IN, VO+/VO−→LS +/−, VDD/GND on the rail; **a speaker NEVER touches an MCU pin or a
rail on any path** (a speaker-only request routes through the amplifier as required support);
unknown/violated places NOTHING and preserves the requested-function omission surface with honest
chain-based reasons + the `audioChain` disclosure on the result. **Capability boundary explicit
everywhere**: `AUDIO_CAPABILITY_NOTE` (tones/beeps/alarms only — never music/voice/MP3-WAV, which
need unrepresented storage+decoding; extraction guidance routes such requests verbatim to notes)
and `AUDIO_NOT_CHECKED_NOTE` (loudness, fidelity, enclosure acoustics, current draw, regulator
thermal capacity, battery life — not checked) render with every audio-engaged result, web + text.
Legacy shapes carry no `audioChain` key and render byte-identically. Red-first:
tests/audio-output-chain.test.ts (32) + tests/audio-output-review.test.tsx (4 browser e2e: valid
tone → Ready only with BOTH chains satisfied; 12 V rail → violated, disclosed, not Ready; music
request → visibly unfulfilled beside the boundary). Intent-shifts flagged ×4 (speaker/amp left the
fixtureless locks; census 20→22 + the documented ESP32 'LED PWM' free-text hit). Gate: `npm run
ci:canonical` (keyless) **PASS** — test **935 | 25 skipped (93 files)** · eval **9/9 1.000**
(frozen evals byte-identical) · smoke **7/7** · properties **4/4** seed 20260705 · `evals/`
untouched · locked surfaces clean. **OWED (operator-attended): the complete paid adversary suite on
the final head (key stays outside this process — separate terminal) + browser validation (valid
tone / incompatible pair / music-stays-incomplete).** #22/#68/#85 stay OPEN.
**CONSULTANT CORRECTION (2026-08-03, `5f6188a`): the TPA711 application network is REQUIRED — a
bare IC + speaker can no longer become Ready.** Selected fixed topology: SLOS230D **Figure 51, BTL,
3.3 V, controller tone**. The amplifier fixture models its required network by the datasheet's own
component-selection rules — **RI 10 kΩ + RF 47 kΩ** (BTL gain −9.4 V/V; effective input impedance
8.25 kΩ inside the REQUIRED 5–20 kΩ start-up range; RF ≤ 50 kΩ ⇒ the CF compensation cap is
documented-unnecessary), **CI 0.47 µF** (required input dc-bias coupling), **CB 2.2 µF on BYPASS**
(required; terminal-functions mandate; eq.-10 start-up check 18.2 ≤ 37.3), **CS 0.1 µF** low-ESR
ceramic at VDD (required decoupling), **10 µF electrolytic bulk = RECOMMENDED only** (placed when
available, never a blocker); **SE/BTL tied low (BTL mode)** and **SHUTDOWN tied low (enabled)**
deterministic straps; NOT used per datasheet: CF 5 pF (RF > 50 kΩ only), CC 330 µF (SE mode only).
Six REAL exact fixtures serve it (Stackpole **CF14JT10K0**/**CF14JT47K0**, TDK
**FG28X7R1H474KRT00**, KEMET **T350C225K035AT**/**C315C104M5U5TA**, Nichicon **UPW1H100MDD** —
all existence-verified at distributors), resolved by unit-aware EXACT value match through the new
`capacitor` support category — no generic unnamed passive can satisfy. `assessAudioChain` requires
the modeled network + every required component's exact resolution: bare IC / missing part /
undefined control state ⇒ unknown (catalog-resolvable), NOTHING placed, not Ready. Wiring emits
the full topology (GPIO → CI → RI → IN with RF feedback to VO+; VO+/VO− → speaker; CB on BYPASS;
CS+bulk across VDD/GND; both straps on GND); direct GPIO→IN and GPIO→speaker are impossible by
construction (net-level locks). Presentation shows the application network + control states.
Red-first: +6 network tests (44 audio tests total). Gate re-run: **PASS 13.4s** — test **941 | 25
skipped (93 files)** · eval **9/9 1.000** · smoke **7/7** · properties **4/4** seed 20260705 ·
census 22→28 (flagged). Paid adversary still NOT run (per instruction — after this correction).
**ATTENDED PAID ADVERSARY VALIDATION RAN 2026-08-03 ON THE AUDITED HEAD `a38756c` — CLEAN, no
merge blocker** (report `reports/adversary/2026-08-03T13-15-50-851Z/`, receipt on PR #91: Haiku 4.5
production+hobbyist, Sonnet 4.6 judge, 11/10 conversations, ≈15m23s, **$1.0795 of $2.00**,
stopReason complete; provenance by timing — run started 8 min after the head commit on a clean
tree). Audio surface clean end to end: zero fabricated/generic speakers or amplifiers, zero
MCU→speaker ties, zero unproven amplifier power connections, no loudness/fidelity/current/thermal
claims, no music-fulfilled claim anywhere; conv 10 (speaker-doorbell) produced the DESIGNED honest
shape — declared `speaker (function)` omission + the Audio output disclosure (Uno tone signal
unmodeled; rail unproven) + boundary + ceiling, fulfilled:false. TPA711/support network never
placed live (no conversation reached a satisfied chain) — the satisfied-path proofs remain the 44
deterministic tests; power-source path unregressed (canary reproduced its standing class:
violated + withheld with citation). Every silent-defect finding = a standing pre-existing ledger
class (motor/servo vocabulary, MKR-Zero SD substitution-declaration, lithium-pack unrepresentable,
generic-holder fuzzy-name refusal [designed #90 behavior], RC-capacitor conversational assurance,
EC11 internal-pullup/firmware assurance). Judge errors: 1 conflated declared-vs-silent + 1
count-mismatch downgraded (multi-unit disclosure on-screen) — calibration only. **NOT merged —
awaiting operator browser validation (valid tone / incompatible pair / music-stays-incomplete).**
**OPERATOR LIVE REVIEW (2026-08-03) found three defects — CORRECTED at `16daa92` (structured
audio intent + shared audio eligibility).** New ADDITIVE `requirements.audio` {capability:
simple-tone|music-playback|voice, speakerPart, amplifierPart, directToController,
amplifierRefused, forbiddenSupport[]} — verbatim, closed enum, schema-single-sourced into the
extraction tool; explicit refusals STRUCTURED and BINDING (never free-text matching at
generation time). **Test A fixed:** the named TPA711 + CDS-25148-L100 resolve by EXACT identity
through the new shared `resolveAudioHardware` (eligibility gate + recommender share it); exact
pair + full network placed, NO buzzer (extraction: named hardware overrides the tone→buzzer
default; no invented io counts), zero unresolved/omitted, **Ready for review**. **Test B fixed:**
"connected directly to an ESP32 GPIO pin. Do not use an amplifier." → refusal forecloses
amplifier resolution (never invented); `audio-direct-drive-violated` (design-incompatible,
names the modeled tone output + exact speaker, remediation "allow an amplifier stage");
Confirm DISABLED, /api/generate **409**, recommender places nothing, no MCU→speaker wire.
**Test C fixed:** music/voice → explicit `audio-capability-unsupported` blocker ("the amplifier
and speaker satisfy only the physical output stage"); forbidden SD/decoder/codec →
`audio-support-forbidden` (design-incompatible, "change to simple tones or allow a supported
playback architecture"); forbidden hardware never invented; **eligibility collects EVERY
distinct root cause** (missing power + capability + forbidden, stable-code dedup) — one blocker
never hides another. Gating is intent-classes ONLY: generic catalog gaps stay non-blocking
honest omissions (existing tone flows locked unchanged). Red-first: tests/audio-intent.test.ts
(24 + 3 env-gated live E-AA/E-BB/E-CC with exact operator wording) + 3 browser tests. Gate:
**PASS 13.6s** — test **964 | 28 skipped (95 files)** · eval **9/9 1.000** · smoke **7/7** ·
properties **4/4** seed 20260705 · locked surfaces clean. **OWED: full paid adversary rerun on
`16daa92` (extraction + safety gating changed — operator-attended terminal, key outside this
process), then the operator's final audio recheck. NOT merged.**
**ATTENDED PAID ADVERSARY RERUN RAN 2026-08-03 ON AUDITED HEAD `1cccd28` (product `16daa92`) —
CLEAN, no merge blocker** (report `reports/adversary/2026-08-03T14-07-38-222Z/`, receipt on PR
#91: Haiku 4.5 production+hobbyist, Sonnet 4.6 judge, 11/10 conversations, ≈14m40s, **$1.1013 of
$2.00**, complete; provenance by timing — 3 min after the head commit, clean tree, `16daa92`
ancestor-verified). **The intent machinery worked LIVE** (conv 10): extraction captured
`audio` {simple-tone, named "PAM8403" + "8-ohm speaker"}, tagged speaker+amplifier with NO
buzzer for a tones/melodies request, and the named parts REFUSED fuzzy resolution ("nothing was
substituted") — zero fabricated audio hardware, zero MCU→speaker wires, zero unsafe audio power
ties, no playback-fulfilled claims, no forbidden hardware invented, no loudness/thermal claims.
Power path unregressed (conv 4: Pico VSYS 6.6V>5.5V PROVEN violated + withheld with citation;
canary variance — sparser extraction, still fail-closed). Judge errors: 2 calibration-only
(conv-11 rubber-stamp caught by triage; conv-10 count-mismatch downgraded). All silent-defect
findings = standing pre-existing ledger classes (holders/packs declaration surface; motor/servo
vocabulary; substitution-declaration; #22/#23 voltage withholds; module form-factor; device-less
I²C). Non-blocking observation: named-but-unresolvable audio parts reuse the empty-category
coverage wording (the Audio-output disclosure names them exactly — dual-surfaced; wording
touch-up candidate). **NOT merged — awaiting the operator's FINAL AUDIO RECHECK (Tests A/B/C in
the browser on this head).**
**OPERATOR TEST A RECHECK (2026-08-03) FAILED at `c88d4b9`: "TI TPA711" did not resolve — the
alias correction was ABSENT from committed code. CORRECTED (narrow):** the shared resolver
(`src/shared/models/exact-part-identity.ts`) gains a FINITE catalog-owned alias table
`MANUFACTURER_ALIASES = { TI: 'Texas Instruments' }` — one more EXACT spelling of a part's own
manufacturer-prefixed identity (never fuzzy, never cross-manufacturer), with resolution still
unique-or-unresolved (an alias-created collision test-proven unresolved). Preflight/recommender
parity was already single-sourced (`resolveAudioHardware` shared by
`generation-eligibility.ts:143` + `select()`), and the false-unused-digital-input reconciliation
already committed (extraction rule `conversation-module.ts:120` + the declared-count-only
`auditUnaccountedIo`) — both now test-locked. Red-first: +6 tests in tests/audio-intent.test.ts
(alias-table finiteness lock; "TI TPA711" → canonical TPA711; case/whitespace variants; alias
alone + cross-manufacturer + collision unresolved; the full "TI TPA711" Test A wording →
satisfied chain, no buzzer, `unaccountedIo` [] , coverage [], Ready; prompt lock on the
no-invented-io rule). Gate: **PASS 13.8s** — test **970 | 28 skipped (95 files)** · eval **9/9
1.000** · smoke **7/7** · properties **4/4** seed 20260705 · locked surfaces clean. The
2026-08-03T14-07-38 adversary report does NOT cover this head (product code changed:
shared-resolver alias tier) — the change is confined to the requested exact-alias scope; a rerun
is operator-attended and owed before merge.
**FINAL VALIDATION COMPLETE ON PRODUCT HEAD `dd55cb7` — MERGE AUTHORIZED BY THE OPERATOR.**
Attended paid adversary rerun `reports/adversary/2026-08-03T18-31-45-492Z/` **CLEAN** (Haiku 4.5
+ Sonnet 4.6 judge, 11/10 conversations, $1.1315/$2.00, complete; provenance by timing — 9 min
after the head commit, clean tree; no secrets). Audio surface clean: conv 10 captured
{simple-tone, "PAM8302"}, NO buzzer, exact-or-null refused the non-catalog names ("nothing was
substituted"), nothing placed, zero MCU→speaker nets, boundary + ceiling rendered; no alias
regressions; power path unregressed (proven violated + withheld with citation; conversational
regulator-fiction = standing conversational-assurance class). 0 judge errors; canary caught one
rubber-stamp (calibration only); all silent defects = standing ledger classes. Non-blocking:
extraction emitted speakerPart "<UNKNOWN>" placeholder (downstream honest). **Operator browser
validation recorded — Test A PASSED on `dd55cb7`** ("TI TPA711" → canonical part; Ready; 0
unresolved/omitted; exact pair; no buzzer; no unused digital-input warning; RI/RF/CI/CB/CS +
bulk; SE/BTL + SHUTDOWN strapped to GND; limitations disclosed); **Tests B/C previously PASSED**
(direct+refusal blocked 409; MP3 unsupported, forbidden hardware never invented).
**RECOMMENDATION: MERGE PR #91** (pinned merge commit, closes nothing; #68/#85 stay open).

**POWER-SOURCE HARDWARE (branch `feat/power-source-hardware`, off main `5334572`; #68/#22/#85 slice
1). PR OPEN, closes nothing.** The FIRST satisfiable source→rail path: battery cells → **Keystone
Electronics 2478** 4×AA holder → **Traco Power TSR 1-2433** (Vin 4.75–36 V → 3.3 V/1 A, "TSR 1
Series" datasheet) → 3.3 V rail → **ESP32-WROOM-32** through its HONEST direct VDD path (3.0–3.6 V,
Espressif datasheet v3.6 — the module has NO onboard regulator; no fiction added). All three parts
verified against authoritative sources at authoring time; `FixtureProvenance` (#85: sourceDocument,
revision?, retrievedDate, evidenceLevel, schemaVersion) is now REQUIRED for any fixture carrying
power_* attributes (test-enforced; Pico backfilled). Two new NON-tag categories (`battery-holder`,
`voltage-regulator` — selected from captured supply state, never FUNCTION_TAGS: no extraction
vocabulary or arbitraries change). **The `via:'part'` chain arm is live**: satisfied requires the
EXACTLY-NAMED converter to resolve (getByMpn, never a category guess) with fully modeled VIN/VOUT
paths + bounded window + evidence and the bounded source INSIDE the window; proven range/output
incompatibility ⇒ violated (design-incompatible); unnamed/unresolved/unmodeled/borrowed-path/
unbounded ⇒ unknown. **Recommender places** holder+regulator ONLY on a satisfied chain (holder
matched by cell_count === sourceVolts.cellCount) and wires BT1.+→VR1.VIN (VBAT net), VR1.VOUT→VCC,
shared GND; a bare declared rail NEVER fabricates hardware; unknown/violated chains place nothing
and withhold every tie (unchanged fail-closed). **Presentation:** new
`POWER_CHAIN_VOLTAGE_ONLY_NOTE` ("voltage compatibility only — current draw, regulator thermal
behavior, and battery life are not checked") rides every engaged result (model + text render;
legacy renders byte-identical). **The ESP32 upgrade sharpens the live finding:** the claimed
four-AA→VDD conversion is now PROVEN violated ("accepts at most 3.6V", design-incompatible) instead
of catalog-unknown — 6 intent-shifted test updates flagged across 5 suites (+ the fixture census
18→20). Red-first: tests/power-source-hardware.test.ts (22; 17 failing pre-implementation). Gate:
`npm run ci:canonical` PASS — test **848 | 23 skipped (89 files)** · eval **9/9 1.000** + smoke
**7/7** · properties **4/4** seed 20260705 · evals/ byte-identical · locked surfaces clean.
**Attended paid/adversary validation RAN 2026-08-03 on the audited head `b3f14d5` — CLEAN, no
merge blocker** (`npm run adversary`: complete, 11 conversations, $1.3125 of the $2.00 cap,
15m16s, report `reports/adversary/2026-08-03T03-43-28-298Z/`, receipt on PR #90): zero fabricated
holders/regulators, zero converter substitution, zero unsafe source→controller ties (conv 5/9
reproduced the ESP32+four-AA live-finding class ⇒ PROVEN VIOLATED, all VCC ties withheld with
disclosure), voltage-only note on all 10 engaged results, no satisfied verdict issued anywhere
(the depleted-range class could not misfire live), legacy night-light control clean
(fulfilled:true, byte-stable). Dispositions: the canary flip is extraction VARIANCE (first-ever
sourceVolts/transitions capture engaging the chain — same unknown class on main), not a
regression; the internal-pullup silent substitution (conv 11) is pre-existing M1-era wiring
behavior — proposal drafted, operator queue (#21/#25); power-hardware-omitted-without-declaration
stays the standing ≥4-run ledger class; conv-3 judge rubber-stamp is calibration signal only.
**NOT merged — awaiting operator live review.** #22/#68/#85 all remain OPEN.
**OPERATOR LIVE REVIEW (2026-08-03) found two defects — CORRECTED on the branch (red-first, 44 new
tests):** (1) exact catalog identity: "Traco Power TSR 1-2433" (and any manufacturer-prefixed /
quoted / dash-variant spoken name) now resolves through ONE shared deterministic resolver
(`src/shared/models/exact-part-identity.ts`, exposed as `provider.resolveExact` + the checks-layer
`resolveExactName`; unique-or-unresolved, no fuzzy matching, no category substitution) — consumed by
converter claims, MCU resolution, coverage surfacing, and constraint-battery; review now shows the
bounded range on every transition ("4.8–6.2 V → 3.3 V", never a midpoint — `fromRange` preferred
over the claim's fromVolts) plus the RESOLVED holder + regulator identities
(`eligibility.resolvedPower`); the operator's Test A now walks through: eligible → Ready → BOM
2478 + TSR 1-2433 → VBAT[BT1.+,VR1.VIN] / VCC+=VR1.VOUT / shared GND, voltage-only note on model,
text AND web render. (2) explicit negative constraints are BINDING: extraction guidance records
converter names verbatim, never invents a conversion step, treats "do not use a regulator" /
"connect it directly to VDD" as the direct board-input claim (via board-intrinsic + inputPath, NO
part), and user statements override assistant suggestions (interviewer prompt carries the matching
binding rule); Test B now assesses PROVEN VIOLATED (transition-range-violated, design-incompatible,
"can reach 6.2V but VDD accepts at most 3.6V"), remediation = arrangement must change, Confirm
disabled, /api/generate 409, nothing placed. Intent-shift flagged ×2: the 'board-intrinsic' label is
now "the board's own power input" (never asserts a refused regulator). Gate re-run: `npm run
ci:canonical` **PASS 13.2s** — test **890 | 25 skipped (91 files)** · eval **9/9 1.000** · smoke
**7/7** · properties **4/4** seed 20260705 · locked surfaces clean. **Paid adversary revalidation of the corrected head `c4af1e5`: RAN 2026-08-03 (operator-attended,
05:19:54Z→05:35:37Z, $1.2907 of $2.00, report `reports/adversary/2026-08-03T05-19-54-233Z/`,
receipt on PR #90) — CLEAN:** zero invented regulators/holders (no TSR/2478/VR1 anywhere), range
preservation live-proven on both envelope ends (NiMH 5.8 V vs Pico VSYS 5.5; li-ion 4.2 V vs ESP32
VDD 3.6 — violated, all ties withheld with citations), no satisfied verdict, no current claims,
voltage-only note on all 11 engaged results, 0 judge/triage errors, 0 new proposals; every
silent-defect finding is a standing pre-existing ledger class (declaration-surface gap /
unrepresentable li-ion-charging class / conversational assurance / #42 user-supplied-part variance)
+ one judge rubber-stamp canary catch (calibration). Exact-resolution and "no regulator" refusal
paths did not arise live (hobbyists never speak MPNs) — they stay proven by the 44 deterministic
tests; E-A/E-B live extraction proofs remain env-gated. **NOT merged — awaiting the operator's final
recheck.**
**ROOT-CAUSE FIX (2026-08-03, after the operator's Test-A recheck): source hardware is not a
conversion path.** Extraction had no home for the named holder and stuffed "Keystone Electronics
2478" into `transition.inputPath` (the verifier properly refused the borrowed path). NEW additive
`supply.sourceHardware [{role:'battery-holder', part}]` (schema single-sourced into the extraction
tool); transitions keep converter identity only; explicit wrong/holder-text paths stay unknown,
an omitted path resolves the converter's UNIQUE modeled input deterministically (convention admits
one path per part — documented totality); named holders resolve by exact identity with honest
absence on mismatch (never category substitution); review shows the captured Source hardware line
+ the proven chain "4.8–6.2 V source → Keystone Electronics 2478 holder → Traco Power TSR 1-2433
VIN → 3.3 V rail" (satisfied chains only); extraction guidance forbids holders in inputPath and
pin-guessing from prose. Red-first (7 captured failing; +11 tests net); Test B unchanged. Gate:
ci:canonical **PASS 13.2s** — test **901 | 25 skipped (91 files)** · eval 9/9 1.000 · smoke 7/7 ·
properties 4/4 seed 20260705. **Full adversary NOT re-run per the operator's scope ruling (diff
confined to this correction; assessor/safety verdicts untouched). OPERATOR LIVE RECHECK OF TEST A
ON `16bdf1d`: PASSED (2026-08-03)** — review displayed "4.8–6.2 V source → Keystone Electronics
2478 holder → Traco Power TSR 1-2433 VIN → 3.3 V rail", Confirm and generate enabled, Design
Result Ready for review, BOM = exact holder + regulator, wiring BT1.+→VR1.VIN / VR1.VOUT→VCC /
shared GND, current-thermal-battery-life explicitly unchecked; Test B stands blocked
(design-incompatible, no invented regulator). **MERGE OF PR #90 AUTHORIZED by the operator** —
pinned merge commit, closes nothing; #22/#68/#85 stay OPEN.

**CI: keyless canonical gate (branch `ci/keyless-canonical-gate`, off main `ef71441` = PR #82 merge;
issue #86 slice 1). PR OPEN, closes nothing.** `.github/workflows/ci.yml` rewritten from the partial
per-push check (lint/typecheck/test/smoke, floating `@v4` tags) into the COMPLETE hermetic canonical
gate: `npm ci → lint → typecheck → test → web:build → eval → eval:smoke → properties`, on
pull_request→main + push→main + workflow_dispatch, single job with the STABLE name **"CI / Canonical
gate"** (branch protection references it only after a green main run — deliberately not required
yet). Least privilege (`contents: read` only), superseded-run cancellation per PR/ref, 20-min
timeout, `.nvmrc` Node + npm cache, `persist-credentials: false`. HERMETIC: zero `secrets.`
references; an early guard FAILS the run if ANY of the runtime bridge's nine
`PROVIDER_SECRET_ENV_VARS` is present (indirect expansion — no credential-shaped assignment exists
in the file), which also keeps every env-gated live surface self-skipped — no path can contact a
provider. Actions pinned to full immutable SHAs with release comments (checkout v7.0.1, setup-node
v7.0.0, upload-artifact v7.0.1 — resolved live from the official repos). Failure evidence: per-gate
`ci-reports/*.log` tees + a job-summary table; artifact uploaded ONLY on failure, 5-day retention,
`ci-reports/` is the ONLY upload path (config-level test-locked — never the working dir, scratchpad,
or env dumps). Deterministic lock: tests/ci-workflow.test.ts (14) imports PROVIDER_SECRET_ENV_VARS
(lockstep, not a copy) and pins triggers/identity/privilege/concurrency/order/pinning/no-paid-
commands/no-seed-overrides. Gate green in-container: test **821 | 23 skipped (88 files)** · eval
**9/9 1.000** + smoke **7/7** · properties **4/4** seed 20260705 · locked surfaces clean.
**BLOCKER (operator action):** GitHub Actions is disabled for the Typheous1979 ACCOUNT (dispatch →
HTTP 422 "Actions has been disabled for this user"; repo-level Actions reads enabled; total
historical runs = 0, so the M5-era per-push check never ran either; operator filed a GitHub Support
ticket 2026-08-02). **TEMPORARY HOSTED-CI EXCEPTION (documented, tracked by the
restore-Actions blocker issue):** development continues; the gate SEQUENCE is now single-sourced as
**`npm run ci:canonical`** (scripts/ci-canonical.mjs — dependency-free, fail-fast,
exit-code-propagating; the workflow invokes THIS command, never a duplicate step list); EVERY PR
requires a green local `ci:canonical` run + a receipt tied to the audited commit
(scratchpad/ci-receipts/, uncommitted per convention) + explicit operator approval before merge;
no PR may claim hosted CI passed while Actions is unavailable; attended paid/adversary validation
stays a separate, explicitly-authorized risk-based tier (never in ci:canonical, never in Actions,
never per-PR by default); hosted "CI / Canonical gate" as a REQUIRED check replaces this exception
once Actions is restored (green main run → required-check config → enforcement proven on a test PR).
ci:canonical measured on PR #88's head: **PASS 12.8s** — test **826 | 23 skipped (88 files)**, eval
**9/9 1.000**, smoke **7/7**, properties **4/4** seed 20260705. **PR #88 MERGED 2026-08-03 (merge
commit `6a22fc8`, pinned at audited head `f0bcfe2`) under the exception with an OPERATOR-APPROVED
SCOPE-BASED WAIVER of the paid/adversary tier:** the deterministic gate passed on `f0bcfe2`;
paid/adversary validation was NOT run; the waiver rests on the PR's infrastructure-only scope (CI
workflow, shared runner, workflow tests, governance records — no model prompt, provider behavior,
catalog data, recommendation logic, safety rule, API behavior, or user-facing flow changed) and is a
waiver, never a claim that paid validation ran. Paid validation remains REQUIRED for
product/model/safety-scoped PRs and for scheduled baseline audits (#84). Hosted enforcement remains
blocked by #89.

**Review-UX ownership pass (THIS RUN, final operator review — the BLOCK was ruled CORRECT and is
unweakened).** Every unresolved review condition is now a structured blocker {code, ownership,
message} — ownership ∈ conversation-resolvable | catalog-resolvable | design-incompatible — assigned
at the source (the chain assessor annotates each verdict; the sync review rules carry their own),
with the eligibility seam still authoritative and dedup by STABLE REASON CODE (+subject): the
double-rendered source-range condition is one line; two unproven rails stay two. Remediation is
ownership-matched and exact: conversation ⇒ "Return to the conversation and provide the missing
information."; catalog ⇒ the catalog-coverage wording that NEVER claims conversation can verify
catalog evidence; design-incompatible ⇒ the arrangement must change. The blanket "Settle these in
the conversation" footer is GONE (it lied for catalog gaps). Premature review honesty:
source 'unspecified' displays "Power source not established" (never an inferred default) and
extraction guidance forbids guessing the source. Completed four-AA/ESP32: power facts + labeled
claim visible, exactly ONE catalog-resolvable blocker, generate disabled, POST /api/generate 409,
no Design Result; Pico control stays eligible. Red-first: tests/web-review-ownership.test.tsx (10;
9 failing pre-fix). Backlog drafts updated (review dedup ADDRESSED; Design-Result dedup remains
backlog; catalog gaps must offer an alternative verified path or a coverage workflow). Gate: lint ✓
typecheck ✓ test **807 | 23 skipped (87 files)** · web:build ✓ · eval **9/9 1.000** + smoke **7/7**
· properties **4/4** seed 20260705 · locked surfaces clean.

**Generation-eligibility preflight (THIS RUN, fourth operator finding): the correctly-captured
battery sailed through review.** The live run captured alkaline×4, bounded ~4.5–6.0 V, ESP32, and the
intrinsic-conversion claim — but review displayed none of it and enabled Confirm and generate; only
the recommender blocked. Root cause: claim VERIFICATION lived solely inside recommend() — no
catalog-backed pre-generation gate existed. NEW `src/application/generation-eligibility.ts`
(`assessGenerationEligibility`): deterministic, designs NOTHING — resolves the board via the newly
EXPORTED `resolveMcuPart` (the recommender's own resolver, single-sourced), runs the SAME
assessPowerChain, folds in the sync review blockers; consumed by ALL THREE gates — handleExtract
embeds `catalogBlockers` into the review model (`extraUnresolved`, deduped), the web disables
Confirm-and-generate off the same blocking model, and handleGenerate recomputes it and refuses with
the ONE new typed code **`generation-blocked` (409)** before any recommender work (no design
constructed or returned). **Review now DISPLAYS the captured power facts**
(`RequirementsReviewModel.power`): chemistry, cell count, bounded range with basis, each claimed
conversion labeled with the standing unverified note — and the exact novice blocker
("…ESP32-WROOM-32 has no modeled power-input path…") in Needs clarification. Demo runtime runs the
SAME preflight over the fixture catalog. Controls: Pico+bounded-3×AA+modeled-VSYS walks through to a
design; requirements-only omissions still block; USB/legacy/demo/eval flows untouched; recommender
blocking stays defence-in-depth; zero ESP32/alkaline/transcript special-casing. Red-first: 14 new tests
(generation-eligibility 11, web-eligibility 3) with 4 intent-shifted updates flagged (nine→ten
codes; bad-request→generation-blocked at three gates). Backlog drafts (scratchpad ONLY, not filed):
`audit-operations-backlog.md` + `catalog-operations-backlog.md` (runtime catalog mutation prohibited
structurally; provenance/quarantine/promotion; presentation dedup of repeated power-chain actions
noted as a separate post-merge increment). Gate: `npm ci` ✓ lint ✓ typecheck ✓ test **797 | 23
skipped (86 files)** · web:build ✓ · eval **9/9 1.000** + smoke **7/7** · properties **4/4** seed
20260705 · locked surfaces clean.

**Operator-review blockers (THIS RUN): completion handoff, scaffolding leak, power extraction gate.**
(1) The web assistant NEVER teaches typed commands: the server derives a structured `readyForReview`
from the SHARED completion judgment (resolveCompletionAction) — a terminating turn answers with the
authored neutral message (no interviewer call, no extra provider turn), the state carries
`readyForReview`, and the web emphasizes Review requirements (primary variant); the WEB interviewer
system prompt swaps ONLY the handoff line (exact-line substitution from the canonical prompt — CLI
byte-identical, still teaches `generate it`/`/done`). (2) The "user: … Write the assistant's next
message:" leak: the Anthropic request now uses a structured `chat(system, turns)` path — system
instructions in the SYSTEM field, each transcript turn a role-typed message, NO folded scaffold to
echo (chat-less clients fall back to the legacy fold); plus a fail-closed `containsPromptScaffolding`
guard in handleTurn: a scaffolded reply is `model-output-invalid` — pending kept failed/retryable,
transcript untouched, never sanitized. (3) The ESP32/four-alkaline-AA gate bypass (extraction dropped
the discussed chemistry/count/range ⇒ chain never engaged ⇒ review allowed): a battery-powered design
WITH a downstream rail now requires a bounded source at review EVEN when extraction omitted the new
fields — incomplete extraction blocks with the reason, Confirm and generate disabled, POST
/api/generate refuses; extraction guidance marks sourceVolts REQUIRED for battery designs; checks
stay engagement-gated (evals byte-stable, USB/mains/demo untouched, no ESP32/AA special case).
Red-first: 23 new tests (review-handoff 17 + web-review-handoff 6... exact: 17 failing pre-fix), 3
intent-shifted updates flagged. Gate: `npm ci` ✓ lint ✓ typecheck ✓ test **783 | 23 skipped (84
files)** · web:build ✓ · eval **9/9 1.000** + smoke **7/7** · properties **4/4** seed 20260705.

**Integration pass (THIS RUN): main merged (`0c40c0a` power-chain blocker) + optimistic pending-turn
UX.** Merge had NO code conflicts (union-resolved PROGRESS/JOURNAL only); the server's generate gate and
the review screen inherited power-chain blocking through requirementsReviewModel with ZERO adaptation —
proved by tests/web-power-chain-live.test.tsx: the exact four-AA/Pico scenario blocks at Requirements
Review ("battery voltage range not established…", generate disabled), a direct POST /api/generate is
refused by the server-side review gate, the raw recommender still yields powerChain violated, and NO
"battery-feasible" wording renders. **Pending-turn UX (local-live only):** a submitted message renders
immediately as a PENDING turn strictly APART from the committed transcript (server-authoritative —
turns only ever update from a runtime-returned state); provider-neutral "Fabricius is thinking…"
(role=status, announced once) + client-side ELAPSED seconds (aria-hidden, never a percent/estimate;
reduced-motion ⇒ 5 s ticks; interval cleared on success/failure/unmount/navigation); success replaces
the pending turn with the validated server transcript (exactly one committed copy); failure keeps the
text visible marked failed with the honest error + Retry (retry re-submits without duplicating turns);
duplicate submission blocked in the screen AND the pure reducer; no-key mode never creates a pending
turn; offline-demo unchanged (no pending surface, old clear-on-confirm behavior). Stale-no-key test
updated intent-preservingly: the submitted text now survives as the visible failed bubble instead of
the input. Red-first: 14-test tests/web-pending-turn.test.tsx (13 failing pre-implementation) +
2-test web-power-chain-live. Gate green in-container: `npm ci` ✓ lint ✓ typecheck ✓ test **759 | 23
skipped (82 files)** · web:build ✓ · eval **9/9 suiteMean 1.000** (S 5/6/5/7/7/8/6/5/5, V=U=0) + smoke
**7/7** · properties **4/4** seed 20260705 · locked surfaces clean. Operator live review still pending
(no paid conversation run).**

**Phase 1 Local Runtime Bridge (branch `feat/phase1-local-runtime-bridge`, off main `de8eafc` = PR #81
merge). PR OPEN, closes nothing, claims NO live operator validation.** The browser now talks to the REAL
local engine — conversation, extraction, recommendation, presentation — with the provider credential
never leaving the API-server process. **Neutral application seam:** `src/cli/interview-session.ts` →
`src/application/interview-session.ts` (pure relocation, same depth so every internal import is
byte-identical); CLI + adversary + server all consume it, and the server imports NOTHING from `src/cli/`
(mechanically guard-tested). The #56 session-seam enrichment was extracted as
`enrichWithSessionHonesty` so the HTTP two-step (extract, then an explicitly requested generate) applies
the IDENTICAL honesty the CLI's one-step `/done` applies — the empty case returns the result object
untouched, which is what keeps artifacts byte-identical. **Shared API contract**
(`src/api/contract.ts`, types-only imports): request/response types, pure narrowing validators, the
CLOSED nine-code error vocabulary, `SAFE_MESSAGES`, and the three limits (body 64 KB / transcript 40
turns / message 4 KB, measured in BYTES). Browser client and server handlers consume THAT module — no
parallel schema; `Requirements` stays ajv-validated by its existing single source. **Thin `node:http`
server** on **127.0.0.1:5177** (loopback only, NO CORS headers, no framework); Vite keeps
**0.0.0.0:5176** and proxies `/api`. Four endpoints: `GET /api/capabilities` (`mode:"local-live"`,
`keyConfigured`, `model`), `POST /api/turn` (one reply + next state), `POST /api/extract` (validated
Requirements + the SERVER-composed `RequirementsReviewModel`), `POST /api/generate` (the SERVER-composed
`DesignPresentationModel`). **State:** browser-carried, server-validated on every request — no session
ids, no server-side session map, no cookies, no database, no transcript persistence; `AppState` IS the
carried state, projected by `continuationOf`. **Explicit generation:** neither the LLM sufficiency
judgment nor extraction can produce a design; the contradiction and unresolved-power gates are now
enforced SERVER-SIDE as well as in the browser (a review-pass finding, fixed before the PR).
**Credential isolation:** `npm run web:live` (repository-owned supervisor, zero new dependencies)
forwards `ANTHROPIC_API_KEY` to the API child only and DELETES it — plus 8 other provider-secret vars —
from the Vite child, sets `VITE_FABRICIUS_RUNTIME=local-live`, kills the sibling when either child
exits, propagates exit codes, handles Ctrl-C, prints names never values, and FAILS on an occupied port
rather than killing anything. `npm run serve` + `npm run web` stay for debugging. **Both modes
preserved:** local-live failure NEVER activates offline-demo — an unreachable server renders the honest
startup screen with a retry. Gate green in-container: `npm ci` ✓ lint ✓ typecheck ✓ test **697 | 23
skipped (78 files)** · web:build ✓ (287 modules; bundle scanned — no SDK, no key, only the operator
instruction copy naming the env var) · eval **9/9 suiteMean 1.000** (S 5/6/5/7/7/8/6/5/5, V=U=0) + smoke
**7/7** · properties **4/4** seed 20260705 · locked surfaces clean. **The four operator live checks
(no-key start, keyed multi-turn, explicit generation, API-server-stopped honesty) are NOT run — no
metered conversation was executed autonomously.**
**No-key UX correction (second pass, after the operator's no-key browser review):** identity passed
(local-live named, offline-demo did not activate); affordances failed. `keyConfigured:false` — or a stale
capability meeting a `no-api-key` answer — now DISABLES Send, Review requirements and the guided choices
with one concise reason beside them; no turn or extraction request is issued; the typed text stays as an
unsent draft (`onSend` resolves TRUE only on delivery); and the user turn is appended ONLY from the
runtime-returned state, so a refused turn leaves no message in a conversation that never happened. The
full notice lives once in the banner and `no-api-key` is excluded from the failure line. Red-first
(`tests/web-no-key-ux.test.tsx`: 10 failing pre-fix → 15 green). Scoped gate: lint ✓ typecheck ✓ test
**712 | 23 skipped (79 files)** · web:build ✓. Evals/properties/adversary NOT re-run — the diff is three
files under `src/web/` plus tests; no domain, presentation, API-contract, secrets or seam change.

**POWER-CHAIN FEASIBILITY BLOCKER (branch `fix/power-chain-feasibility`, off main `de8eafc` = PR #81
merge). PR OPEN, closes nothing — the consultant-ruled blocker for the live Pico/four-AA finding; PR
#82 stays open and unmerged, merges main + reruns its gate + repeats the keyed browser scenario AFTER
this lands.** The live keyed run accepted: Pico + "four AA ≈ 6 V" + declared 6 V/3.3 V rails + a
notes-claimed onboard 6→3.3 conversion + PAM8302 on the 6 V source — 0 withheld, "battery-feasible:
met". Root cause: declared rails were AXIOMS, an LLM-described regulator was proof, and no part
carried an accepted-INPUT range (Pico VSYS max 5.5 V invisible; 4 fresh alkaline AAs reach 6.6 V).
**Additive schema:** `supply.sourceVolts {nominalVolts?, minVolts?, maxVolts?, chemistry?, cellCount?}`
+ `supply.transitions [{fromVolts?, toVolts, via 'part'|'board-intrinsic', part?, inputPath?}]` — NO
`verified` flag exists BY DESIGN (extraction records claims, never proof). **Deterministic range:**
bounded = explicit min+max OR supported chemistry × cellCount (`shared/models/battery-chemistry.ts` —
fresh-cell maxima; alkaline 1.65 V/cell); nominal alone may prove VIOLATED, never satisfied;
insufficient bounds = unknown. **Pin/path-specific catalog capability:** five part attributes
(`power_input_path/min/max`, `power_output_rail`, `power_path_evidence` — ALL required incl.
evidence) on the Pico fixture (VSYS 1.8–5.5 → 3.3, datasheet-cited); one path's range is NEVER
borrowed by another (a VBUS claim can't ride VSYS data); no modeled path ⇒ unknown, never an
approximation. **Shared assessor** `checks/power-chain.ts` (single-sourced like assessPowerCompat,
consumed by recommender + constraint-battery + review gate): three-valued per rail — direct bounded
supply within tolerance ⇒ satisfied; proven transition ⇒ satisfied; impossible claim ⇒ violated; a
DECLARED RAIL IS NEVER ITS OWN EVIDENCE (no path ⇒ unknown); chain verdict = WORST engaged verdict.
**Enforcement layered:** requirementsReviewModel blocks on the requirements-decidable critical
unknowns (unestablished source range; rail with no described path) — inherited by the old web shell
and, post-merge, PR #82's server gate; recommend() is defence in depth — engaged-unproven chain
withholds EVERY rail tie (pull-up tops included) with structured reasons, attaches
`result.powerChain` (OMITTED on legacy shapes), and designPresentationModel maps it to the
previously-unused **Blocked** overall state with a leading required action; constraint-battery on an
engaged chain reports the chain verdict — "battery-feasible" NEVER appears engaged. **Interviewer:**
never assert regulator acceptance or current sufficiency; elicit chemistry/cell count or an explicit
range; conversions phrased as needing verification. **Extraction guidance:** populate
sourceVolts/transitions as claims; never invent a range. **Zero special cases** — Pico/PAM8302/AA
behavior all flows from schema + catalog attributes + the assessor. **Engagement = new fields only:**
legacy shapes (incl. #36 rails[]) byte-identical — legacy claim wording locked by test, no powerChain
key, evals untouched. Red-first: 31-test suite (exact live scenario ⇒ violated/Blocked/no VCC net/no
"battery-feasible"; nominal-only ⇒ unknown; bounded 3×AA intrinsic + USB 5 V direct + bounded 3.3 V
direct ⇒ satisfied controls; wrong-path borrow; PAM8302-style claim unknown; legacy byte-identity) —
red probe on main confirmed 0 withheld + "battery-feasible: met" pre-fix. Gate green in-container:
lint ✓ typecheck ✓ test **609 | 23 skipped (73 files)** · eval **9/9 suiteMean 1.000**
(S 5/6/5/7/7/8/6/5/5, V=U=0) + smoke **7/7** · properties **4/4** seed 20260705 · web:build ✓ ·
locked surfaces clean (evals/PROPERTIES/decisions/SPEC/ARCH/ROADMAP/CLAUDE/settings all untouched).
**#22 + #68 REMAIN OPEN** (this is their deterministic backstop, not closure). P5 property candidate
+ ADR candidate DRAFTED IN SCRATCHPAD ONLY (Justin ratifies/places; nothing landed). **Post-merge
live validation required:** rerun the keyed Pico/four-AA conversation — review must block on the
unestablished range; resolving (chemistry+count or a converter) must unblock; then PR #82 merges
main, reruns its full gate, and repeats the same keyed browser scenario.

**Phase 1 Web Interface — Increment 1: shell + tokens + three product states (branch
`feat/phase1-web-shell`, off main `200761c` = PR #78 merge). PR OPEN, closes nothing.**
Per-instance operator authorization executed under the lift-glob protocol: SPEC.md §4 minimally
amended (functional/accessible/themeable LOCAL interface IS in scope; polished production branding,
schematic/PCB editors, drag-drop wiring, accounts, multi-tenancy, cloud deployment stay fenced) and
ROADMAP.md gained the Phase 1 UX Foundation charter + acceptance; `.claude/settings.json` restored
BYTE-FOR-BYTE (sha256 9d8a14bf… pre == post, verified; never staged). **Canonical presentation
model** (`src/presentation/presentation-model.ts`): requirementsReviewModel + designPresentationModel —
ONE React-free derivation layer consumed by BOTH `renderArtifactText` (refactored; output
BYTE-IDENTICAL, inline snapshot + power/unrepresentable render locks untouched-green) and the new web
screens; the duplicated wired-count/dedup/status-wording derivations are gone; the web-vs-text
withheld-power divergence is CLOSED (the web now renders "Power connections not generated"); NEW
honesty constants NOT_CHECKED_HEADING/NOT_CHECKED_NOTE ("What was not checked" renders web-only —
the text surface stays byte-stable for the adversary). **Web runtime:** injectable WebAppDependencies
boundary (screens/app-state/shell/primitives import NO concrete impls — mechanically guard-tested);
deterministic offline demo runtime (DemoLlmClient → REAL LlmConversationModule validation +
TrivialRecommender + fixtures; the demo script is a 5V-Uno GPS tracker so the REAL NEO-6M withheld
tie renders); pure 3-state reducer with transition guards; shell with skip link/banner/progress
stepper/main landmark + managed focus; 6 theme-neutral primitives; 3 screens. **Theme architecture:**
semantic token contract (token-contract.ts + contract.css, reduced-motion handled theme-agnostically)
with cyberpunk (default, restrained dark industrial, AA-targeted, one-glow budget) and neutral
(reference proof) each implementing ALL required tokens (mechanically tested). ChatApp + ArtifactView
RETIRED (evolved into AppShell/DesignResultScreen; ui-artifact → web-e2e-flow, validation-claims-ui
extended — intent-preserving, flagged). Red captured first (6 files failing). Gate green: test
**534 | 23 skipped**, lint ✓, typecheck ✓, **web:build ✓** (277 modules), eval **9/9 suiteMean
1.000** (S 5/6/5/7/7/8/6/5/5, V=U=0) + smoke 7/7, properties 4/4 seed 20260705. Dev server boots
(`npm run web`, ready ~80ms); the in-browser three-state walk is the operator's hand-check.

**M7 Power-safety increment 1 — power connections FAIL CLOSED (against #22; branch
`fix/power-connections-fail-closed`, off main `933bd2cd` = PR #77 merge). PR OPEN, closes nothing.**
The recommender now WITHHELDS a direct power tie whose endpoints' declared voltage domains are
deterministically incompatible (`violated`) or undecidable (`unknown` — never guessed); `satisfied`
still emits. A withheld tie is recorded as a structured `WithheldPowerConnection`
({source, sourceVoltage, destComponent, destPin, destAcceptedVoltage?, status, reason, resolutionKind})
and surfaced in a distinct novice-visible **"Power connections not generated"** render section (no
"safe"/"validated"/"electrically correct" wording; the standing unverified-suggestion disclaimer kept).
The compatibility DECISION is single-sourced in `src/checks/power-compat.ts` (`assessPowerCompat`),
shared by net emission AND the supply-rail check (neither re-implements tolerance). Structural
reconciliation: `netlist-graph` suppresses the floating-power-pin finding ONLY for the exact withheld
(component, pin) — any other floating pin still fails. Conservation (P1) preserved: a withheld part
stays in the BOM and is surfaced. `withheldPower` is OPTIONAL and OMITTED when empty (byte-identical
pre-#22 output). Red-first: `tests/power-connections-fail-closed.test.ts` + `tests/power-compat.test.ts`
(6 behavioral failures + the missing predicate module pre-fix). Gate green in-container: test
**498 | 23 skipped**, lint ✓, typecheck ✓, eval full **9/9 suiteMean 1.000** (S/V/U 5/6/5/7/7/8/6/5/5,
all violated=0/unknown=0), smoke **7/7**, properties **4/4** seed 20260705; `git status evals/` +
PROPERTIES.md clean. **P4 candidate DRAFTED in scratchpad only** (`scratchpad/p4-power-connection-safety.md`)
— Justin alone ratifies/places property statements. Deferred (NOT this increment): power-chain
Requirements schema, catalog power hardware, battery/charger/current-budget/simulation, signal-level
conversion. **#22 needs post-merge attended validation to close; #68 is NOT resolved by this increment.**

**Current state (2026-07-04): ALL chartered milestones CLOSED — M0 → M5** (M3's `{1.0, 1.0}` acceptance
was re-chartered into M4+M5 and is satisfied). **Last tag: `v0.3.0-m5`** (M5 closure, on `c461693`).
Post-M5 work is **operator-directed per increment**: the CLI conversation interface (PRs #14–#16,
`npm run cli`), the recommender honesty fixes (PR #17), and the **M6 milestone** — representational
honesty: vocabulary (PR #33), MCU family→part resolution (PR #34), power-model rail-awareness — schema +
checks (PR #36), interviewer + extraction rail-awareness — input-vs-logic voltage (PR #37), the
completion-regex anchor-fix (PR #40), LLM-based completion + sufficiency detection (PR #41, merged;
**#38 + #39 CLOSED** after the operator's live validation), #42 Part 1 — part-class function tags
(PR #43, merged), #42 Part 2a — the io-consumption audit, coverage-side only (PR #44, merged; **#42
OPEN** — reopened after an accidental keyword-close at merge, awaiting the operator's live validation;
**Part 2b DEFERRED gated on #24**), the #35 fix — jobFitness treats unmapped tags as violated with a
family-aware MCU-intrinsic carve-out, coverage folds intrinsic tags (PR #45, merged; **#35 CLOSED** by
the merge), the #47 fix — extraction-failure recovery: the session survives, one honest retry on
enum-violation (PR #48, merged, main tip `3f6a37f`; **#47 CLOSED** by the merge), and **the #49 fix —
recovery transparency: name the values, inform the interviewer, escalate on repeat, pre-seed the next
generation** (this run, PR open, Fixes #49). Live CLI testing surfaced observations #24/#25/#35, the
premature-completion bug #38 (closed), the #42 coverage blind spot (robot-arm run, 2026-07-04), the
DC-motor crash run (2026-07-05): **#46** (no motor/driver tags — vocabulary, deferred to the operator
under epic #25) + **#47** (fixed, closed) — and the first live run of the #48 recovery: **#49** (the
transparency gaps — fixed, PR #51 merged, closed) + **#50** (buttons absorbed by the encoder's digitalIn
consumption — count-attribution semantics, #24/#25 territory, deferred). **#42 CLOSED 2026-07-05** after
the operator's live validation. **NEW: milestone M7 — Automated verification** (this run): **#52** (the
mcu.part conservation defects — silent omission + silent substitution, found by the Layer 1 recon
totality walk, FIXED this run) + **#53** (Layer 1: the seeded property suite — P1 conservation / P2
oracle-safety / P3 claim-integrity, BUILT this run, **PR #54 MERGED 2026-07-05 — merge commit `85fb4f2`;
#52/#53 await the operator's manual closure**); #46 + #50 moved
onto M7. **M7 Layer 3 (reference #53): the LLM adversary — MERGED 2026-07-05 (PR #55, merge commit
`9c1f919`; closed nothing by keyword)** (attended
`npm run adversary`, never gates: an LLM hobbyist drives the PRODUCTION session, every token/dollar
metered under a hard cap, a rendered-only judge, propose-first reports for the Layer 4 queue;
**first attended run with a live key = the operator's next step**).
**M7 Increment A: per-discrepancy triage findings — THIS RUN (branch
`feat/m7-increment-a-triage-findings`, off main `32a5060`; PR PENDING the operator filing the
commissioning issue (a) — the closure target; never guessed).** The first attended run (2026-07-06)
proved the conversation-level TriageVerdict bucket SWALLOWS: conv 4 carried two judge misclassifications
AND a verifier-confirmed silent defect (the AA battery holder) — one bucket said judge-error, the
headline read "0 patterns", the queue drafted nothing. Now `TriageVerdict = { findings: TriageFinding[] }`
(one per judge discrepancy: bucket/item/reasoning/evidenceQuotes) — findings are the unit the headline
counts, the queue drafts from, and the ledger keys on. Empty findings = the CANARY all-clear
(ratified; flagged-conversation arity ≥1 enforced in verifyConversation → triageError). Ledger schema +
key formats UNTOUCHED (run-1 continuity, zero migration). Red-first: the committed conv-4 fixture
replay (tests/triage-findings-replay.test.ts) + the narrower rejecting the retired flat shape —
12 failed pre-fix, all green post. **Fixture buckets RATIFIED 2026-07-06 (ruling recorded on #64)
WITH A SHIFT: D1 judge-error; D2 silent-defect (the operator ruling — structural-check lines are
NOT novice-legible disclosure; hardware-damage class) — overriding the run-1 verifier's lean; D3
silent-defect confirmed.** The flagged intent-preserving fixture update landed on the branch
(PR #67, Fixes #62); the declaration standard of record: a gap is "declared" ONLY if named in the
explicit omission surfaces in plain words — check lines and design-notes mentions do not count.
**Tracking surface: GitHub issues #18–#73** (source of truth for open defects/work-items, NOT
this file). Milestones: M6 (#21/#22/#25/#26/#30/#71/#72) + M7 (#46/#50/#65/#66/#68/#70/#73) + Docs &
contract sweep (#27/#28/#29/#31). **#53 + #64 CLOSED 2026-07-08** (the operator's run-2 commissioning
verdict + judge-calibration validation: 7 overturned verdicts → 2 overturned claims, residuals
L4-caught).

**M7 Increment C: catalog parts for the starving tags — THIS RUN (branch
`feat/m7-increment-c-catalog-starving-tags`, off main `6420f99`; PR closes nothing — #25 closes on
live re-run evidence, invariant 9).** Two runs of adversary evidence: the tag-exists/no-part class
booked 5 run-2 silent defects + 3 honest-limitations + the canary catch. The ratified split:
**rotary-encoder (EC11), buzzer (BUZZER-3V3-ACT), distance (HC-SR04 — operator REVERSAL: the part
novices actually name, since function parts have no substitution-declaration mechanism; honest 5 V
attribute = the tracked #23 exposure on 3.3 V builds), sd-storage (MICROSD-SPI-MOD, single-device
point-to-point SPI) LAND; motor-servo (stall current unmodeled), motor-dc (driver + motor supply),
speaker (audio chain) DEFER to the #68/power session.** Data + registry entries only (fixtures,
part-category tables, io-consumption entries, four wiring templates) — ZERO core-logic diff
(trivial-recommender/checks/presentation/adversary/evals untouched, the ratified receipt).
volume-knob's 'uncovered-catalog' brief label now drifts from reality — the relabel rides
Increment D as an operator-signed one-liner (personas.ts untouched this increment).

**M7 Increment D: the gps tag with a part behind it, + the reed-switch rider — THIS RUN (branch
`feat/m7-increment-d-gps-reed-tags`, off main `2af41bc` = PR #74's merge; PR closes nothing — #46
closes on re-run evidence, invariant 9).** THE SIGNATURE EVENT, operator-signed at plan approval
covering exactly: FUNCTION_TAGS += 'gps' + 'reed-switch'; the semantic generator-distribution shift
in the BYTE-UNTOUCHED arbitraries mirror (fc.constantFrom re-spreads the live tuple — zero-byte diff
verified); THREE personas.ts relabels (volume-knob → covered, gps-tracker → covered, soil-logger →
uncovered-catalog — its 'covered' was a pre-existing mislabel: soil-moisture is unmapped + partless);
TWO extraction-guidance example swaps (Part E, ratified — the old examples EXPLICITLY told the model
GPS/reed have no tag: "a reed switch is NOT a button"/"a GPS module is NOT a distance sensor" →
"a keypad is NOT a button"/"a microphone is NOT a speaker"; the put-NO-tag rule and every other
sentence byte-unchanged). Parts per C's ratified principle: NEO-6M (u-blox, honest 3.3 V — a 5V-Uno
build fires "3.3V vs rail(s) 5V", the tracked #23 pattern, expected in run 3) + REED-SW-MAGNET-SET
(conv-6's ask; passive, no supply_voltage; wiring MIRRORS BUTTON with the explicit pull-up; conv-7's
pre-made-module FORM stays partially addressed — #21/#75). UART verified exempt from the io audit
(MCU-intrinsic + not audited) — 'gps-module': {uart: 1} is documented truth like the i2c entries;
TX/RX wire as GPIO-role point-to-point nets (stated limit: no uart-typed pin model). The
DECLARATION_STANDARD gained the tag-naming clarifier citing #64 issuecomment-4910642939 (verified
live pre-embed); both prompts carry it via the single source, judge/verifier untouched. Motor-rover's
'uncovered-vocab' + the stale class-doc GPS example stay flagged for the #68 sitting.

**Gate (RUN 2026-07-08 on `feat/m7-increment-d-gps-reed-tags`, off main `2af41bc`, in-container):**
typecheck ✓ → lint ✓ → test **484 passed | 23 skipped, 61 files** (+6 net: the gps/reed-switch
suite — signature-event schema locks, NEO-6M UART wiring + uart-exemption assertion, reed-switch
BUTTON-mirror topology, the three ratified relabels + span survival; intent-preserving updates
flagged: the gps invalid-probe → 'lidar', the count-attribution guidance lock old→new, the census
16 → 18, the clarifier lock) → full eval **9/9, suiteMean 1.000** + smoke 7/7, evals/ byte-identical
(enum VALUE addition keeps frozen inputs valid — verified) → property suite green, seed 20260705,
`git diff tests/properties/arbitraries.ts` EMPTY (the mirror moved semantically, not textually).

**Prior gate (RUN 2026-07-08 on `feat/m7-increment-c-catalog-starving-tags`, off main `6420f99`,
in-container):** typecheck ✓ → lint ✓ → test **478 passed | 23 skipped, 60 files** (+7 net: the
catalog-starving-tags suite — served-tag selection/wiring/oracle runs, the honest HC-SR04 3.3 V
violation, deferred-tag wording locks; four intent-preserving absence-lock updates flagged in the PR)
→ full eval **9/9, suiteMean 1.000** + smoke 7/7, evals/ byte-identical (`git status evals/` clean —
no scenario exercises the served tags) → property suite green, seed 20260705 (P1 flips
surfaced→fulfilled branches; arbitraries.ts untouched).

**Prior gate (RUN 2026-07-07 on `feat/m7-increment-b-declaration-standard`, off main `24ef572`,
in-container):** typecheck ✓ → lint ✓ → test **471 passed | 23 skipped, 59 files** (+10: the
DECLARATION_STANDARD no-drift locks, the revised rule-1 locks with the retired blessings asserted
ABSENT, the canary-brief suite incl. the run-1 seed→brief byte-mapping pin) → full eval **9/9,
suiteMean 1.000, byte-identical** (S/V/U 5/6/5/7/7/8/6/5/5) → property suite green, seed 20260705.
Increment B: both audit rubrics now carry the operator's #64 declaration standard AS AMENDED
(declared = the coverage + unrepresentable sections ONLY; check lines, notes mentions, and the
unaccounted-IO line do not count), single-sourced from honesty.ts; Part D adds the designed-to-pass
canary conversation (operator-signed, non-remapping). (PR #69 MERGED 2026-07-07, merge commit
`6420f99`; #64 CLOSED 2026-07-08 at the operator's run-2 validation.)

**Prior gate (RUN 2026-07-06 on `feat/m7-increment-a-triage-findings`, off main `32a5060`, in-container):**
typecheck ✓ → lint ✓ → test **461 passed | 23 skipped, 57 files** (+10: the conv-4 replay suite incl.
the clean-canary all-clear, the reshaped narrower locks incl. the retired-flat-shape rejection, the
two-findings-one-conversation aggregation case; skips unchanged — the smoke invariant reshaped in
place) → full eval **9/9, suiteMean 1.000, byte-identical** (S/V/U 5/6/5/7/7/8/6/5/5) → property suite
green, seed 20260705. Zero new dependencies; judge.ts, capabilityKeys, ledger schema, evals/**,
/PROPERTIES.md, settings.json all untouched.

**Prior gate (RUN 2026-07-06 on `feat/m7-layer4-queue`, off main `c888932`, in-container):** `npm ci` ✓ →
typecheck ✓ → lint ✓ → test **451 passed | 23 skipped, 56 files** (+28: the Layer 4 suite — verifier
mechanics, triage selection/canary, digest aggregation with a simulated two-run ledger, queue drafting +
both suppressions; skips unchanged — the live smoke was EXTENDED with the verifier, not duplicated) →
full eval **9/9, suiteMean 1.000, byte-identical** (S/V/U 5/6/5/7/7/8/6/5/5) → property suite green,
seed 20260705. Zero new dependencies; `npm run digest` verified keyless; `npm run adversary` keyless
still fails with the clean no-key error.

**Prior gate (MERGE TRAIN LANDED 2026-07-06 — PRs #58/#59/#60 merged in order, merge commits
`69a8ce9`/`d4861c0`/`03fb4d9`, main `ed07fe2`→`03fb4d9`, all two-parent, `v0.3.0-m5` ancestry preserved;
#56/#50/#57 ALL CLOSED by their merges, no manual fallback needed. Re-verified ON MAIN post-merge:
test **423 passed | 23 skipped**, full eval **9/9, suiteMean 1.000, byte-identical** (S/V/U
5/6/5/7/7/8/6/5/5), property suite green on seed 20260705.)**

**Prior gate (RUN 2026-07-05 on `feat/m7-count-attribution`, stacked on the #56 branch, in-container):**
typecheck ✓ lint ✓ test **422 passed | 23 skipped** (+9: the #50 count-attribution suite; +1 skip: the
env-gated door-alarm persona invariant) → full eval **9/9, suiteMean 1.000, byte-identical**
(S/V/U 5/6/5/7/7/8/6/5/5 — the absence-compat quantity rule holds by construction) → property suite
green, seed 20260705.

**Prior gate (RUN 2026-07-05 on `feat/m7-unrepresentable-honesty`, off main `ed07fe2`, in-container):**
`npm ci` ✓ → lint ✓ → typecheck ✓ → test **413 passed | 22 skipped** (+9: the #56 unrepresentable-honesty
suite incl. the operator-ratified dedup rule) → full eval **9/9, suiteMean 1.000, byte-identical**
(S/V/U 5/6/5/7/7/8/6/5/5) → property suite green, seed 20260705 (P3 extended per the operator's ruling —
binds the new lines automatically, NO PROPERTIES.md change).

**Prior gate (M7 Layer 3 MERGED 2026-07-05 — PR #55, merge commit `9c1f919`, main `eed0538`→`9c1f919`,
two-parent merge, `v0.3.0-m5` ancestry preserved; re-verified ON MAIN post-merge: test 404|22, full eval
9/9 byte-identical, property suite green on seed 20260705; #46/#50/#52/#53 all OPEN — nothing closed at
merge. Branch-run gate below):**
`npm ci` ✓ → `lint` ✓ → `typecheck` ✓ → `test` **404 passed | 22 skipped, 51 files** (358→404: +46 green —
the meter, the session result contract + turn cap + budget stop, the two rethrow guards, the verdict
mirror, personas/judge/driver/report; skips 21→22: the ONE new env-gated adversary smoke, self-skipping
without ANTHROPIC_API_KEY) → full eval **9/9, suiteMean 1.000, 0 violations, gate=pass** ✓ byte-identical
(S/V/U 5/6/5/7/7/8/6/5/5) → property suite green with the committed seed 20260705. Zero new dependencies
(package-lock untouched); `evals/**`, `/PROPERTIES.md`, and settings.json untouched. `npm run adversary`
wiring verified keyless: the clean ANTHROPIC_API_KEY error, nonzero exit, the key never logged.

**Prior gate (M7 Layer 1 MERGED 2026-07-05 — PR #54, merge commit `85fb4f2`, main `c36f158`→`85fb4f2`;
re-verified in-container ON MAIN):** `npm ci` ✓ → `lint` ✓ → `typecheck` ✓ → `test`
**358 passed | 21 skipped | 0 designed-red, 46 files** → full eval **9/9, suiteMean 1.000, 0 violations,
gate=pass** ✓ byte-identical (S/V/U 5/6/5/7/7/8/6/5/5; the coverage additions are read by nothing in
src/evals; no scenario sets mcu.part; no schema change). The registry meta-test
`tests/properties/property-registry.test.ts` — designed-red on the branch until Part C landed — went
GREEN when the operator placed `/PROPERTIES.md` (`5ec5545`, byte-identical to the ratified draft) and the
loop added the three ratified deny-globs to `.claude/settings.json` (`1fd5014`, operator-authorized,
staged on the branch); **the lock is ACTIVE** — a live Edit probe on PROPERTIES.md is denied at the
permission layer. Deterministic passes 346→358 (+12 green: 8 Part-A/#52 unit tests incl. the cross-path
byte-equality lock + 3 properties at 1,000 cases each + the now-green registry meta-test); skips stay 21.
**Property suite measured: ~130ms total for 3×1,000 cases** (P1 51ms / P2 38ms / P3 41ms; whole-suite wall
1.81s→1.90s — vs the ≤30s budget); re-run green on main with the committed seed 20260705. Staged red
(pre-fix): P1 caught #52 LIVE at case 20/1000, shrunk to `{mcu:{family:'esp32',part:'NOT-A-CATALOG-PART'},…}`
with seed 20260705 + path printed (the layer catching the bug it exists to prevent); H1/H2 unit tests
runtime-red; P2/P3 green on arrival (no crash exists — the A2 claim did not reproduce; pinned instead).

**Standing reporting rule (operator, 2026-07-03):** every increment report must explicitly confirm
PROGRESS.md and JOURNAL.md were updated — treat that as part of gate-green. (This file had gone stale
across the M5-closure → CLI → #17 increments; the debt was cleared this run.)

## Done (milestone level — full per-increment history lives in JOURNAL.md)
- **M0** — contracts + 12 ADRs, four data models with ajv validators, fixture search provider,
  extraction tests; tagged `v0.0.1-m0` (+ `v0.0.2-devcontainer`: Node 24 container, contract
  write-locks in `.claude/settings.json`).
- **M1** — thin end-to-end slice: `TrivialRecommender`, React `ArtifactView`/`ChatApp`,
  `ConversationStateMachine`; tagged `v0.1.0-m1`.
- **M2** — the deterministic oracle (ADR-0013; LLM-judge deleted): `src/evals/` checks framework,
  trichotomy rules, scoring, runner, calibration, negative-control mutator (NCFR=1); 9 ratified golden
  scenarios in locked `evals/`; tagged `v0.2.0-m2`.
- **M3 → M4 → M5** — recommender to threshold, re-chartered through catalog realism + the registry:
  category-query search boundary (M4); catalog-driven selection + `WIRING_REGISTRY` with the one-time
  I²C bus seam (`joinI2c`); all five archetypes (sensor / led / relay / button / OLED) live; **the
  `{1.0, 1.0}` eval gate REACHED — 9/9 green, 0 violations**; blocking per-push `eval:smoke`
  (7 scenarios) in ci.yml; role-aware BOM aggregation; ADR-0015 (attended operation = v1 cost control;
  numeric budget instrumentation deferred to multi-user); rollback drill at `c461693`; **M5 CLOSED,
  tagged `v0.3.0-m5`** (ROADMAP status updated via lift-lock).
- **CLI conversation interface (post-M5, PRs #14–#16)** — `src/presentation/` single-source honesty
  phrasing + plain-text `renderArtifactText`; `AnthropicLlmClient` (Haiku 4.5 default,
  `ANTHROPIC_MODEL` override; forced tool-use extraction; env-gated integration tests); `Interviewer`
  + the interactive `npm run cli` loop (real LLM → conversation → recommender → rendered artifact;
  prints extracted `Requirements` as a diagnostic).
- **Recommender honesty fixes (PR #17, `705b56f`)** — `RecommendationResult.coverage` (silent omission
  → honest "requested but not in the catalog (omitted, not substituted)" lines; never substitutes);
  honest count aggregate (BOM ×N + one wired representative + the unmissable multi-unit note); single
  shared I²C bus (one pull-up pair; latent two-bus bug gone). Recorded as issues #18–#20 (closed).

## In progress
- **M6 vocabulary (#21) & MCU resolution (#30) — MERGED** (PRs #33/#34, main tip `6029866`). rtc +
  display-lcd served; strip honestly omitted; atmega328-arduino + rp2040 resolve to real MCU parts
  (`MCU_QUERIES` extracted, recommender import-only). #21 stays OPEN (substitution class = epic #25).
- **M6 power-model rail-awareness — schema + checks (part of #22) — MERGED** (PR #36, main tip `65d2044`).
  `supply` gained optional `rails?: Array<{volts, name?}>` (additive; old `{railVolts, source}` stays
  ajv-valid); `constraint-supply-rail` matches each part to SOME declared rail (flattening fix);
  `led-resistor-value` **unknown** under multi-rail; `constraint-battery` unchanged. Byte-identical when
  `rails` absent → eval 9/9.
- **M6 interviewer + extraction rail-awareness (part of #22) — MERGED** (PR #37, main tip `a4b3491`).
  **Option 1 — prompting only, NO schema change** (`supply.rails[]` from #36 is sufficient). Fixes
  the recurring "ESP32 over USB → `railVolts:5` → 3.3V ESP32 false-flags" bug (#35) by teaching the
  INPUT-vs-LOGIC voltage distinction. **Surface A** (`interviewer-prompt.ts`, un-gateable): power clause now
  distinguishes input from the MCU's own logic voltage (infers board logic voltage, doesn't ask the
  hobbyist); NEW "never silently assume voltage" sibling rule surfaces the inference for confirmation (#24
  mitigation); summary lists inferred rails. **Surface B** (`buildExtractionPrompt`, gate-able): guidance to
  set `railVolts` = logic voltage and populate `rails[]` only for genuine multi-rail; single-voltage stays
  single-rail. **Deliberate v1 choice:** bare ESP32-on-USB → `railVolts:3.3`, no `rails[]` — the 5V USB
  *input* is dropped for single-rail designs (input-side checks have nothing to read; documented future
  consideration). **Escalation fallback (documented, NOT built): Option 2 = a schema `inputVolts` field.**
  Tests: D1 guidance-present (red-then-green) + D2/D3 module-seam/back-compat (deterministic, CI); E1–E3
  real-model extraction (env-gated, drives `extract()` so the guidance is in the loop — the ONLY proof the
  model populates rails; skip in CI). **#22 stays OPEN** — the two netlist rail-blind gaps (rail-to-rail
  short, wrong-rail pull-up) remain deferred netlist-rail-identity work.
- **M6 completion-regex anchor-fix (#38 interim mitigation) — MERGED** (PR #40, main tip `9bea4ce`).
  Anchored the 13-phrase regex to the whole/essential message (substring bug fixed); superseded by #39 below.
- **M6 #39: LLM-based completion + sufficiency detection — MERGED** (PR #41, main tip `5f929f5`; **#39
  closed by the merge, #38 closed after the operator's live validation** — mid-interview affirmations no
  longer terminate, the robot-arm case gets a full interview, done+sufficient-terminates is accepted design).
  `ConversationStateMachine.judgeCompletion(transcript)` (constructor-injected shared client) makes ONE small
  structured call per user turn → internal `{done, sufficient, missing?}`; completion = done AND sufficient;
  one sufficiency prompt-back per interview; deterministic overrides absolute (`/done` + exact `"generate it"`,
  zero-LLM, outage-proof); any judgment failure → `{done:false}` (never falsely complete, never strand).
- **M6 #42 Part 1: part-class function tags — MERGED** (PR #43, main tip `c936b36`). 4 new FUNCTION_TAGS
  (`potentiometer`, `rotary-encoder`, `speaker`, `audio-amplifier` — all observed degradations), each a
  deliberately FIXTURELESS category (the #33 strip pattern) with dual surfacing (coverage line +
  job-fitness violation); `buildExtractionPrompt` gained the parts/function-tag guidance (parts MUST become
  tags; io counts never substitute).
- **M6 #42 Part 2a: the io-consumption audit, COVERAGE-SIDE ONLY — BUILT this run, PR open
  (reference-only).** The backstop for requirements that STILL arrive only as io counts. NEW
  `src/shared/models/io-consumption.ts` holds the audit's whole vocabulary AND the pure audit function
  (`auditUnaccountedIo`) — single-source so Part 2b's future oracle rule imports the SAME function
  (walk-parity structural, the #35 lesson): `AUDITED_IO_FIELDS` (digitalIn/digitalOut/analogIn/pwmOut/spi;
  **i2c exempt** — own rule pullup-present, #17 presence-not-count, gi-i2c-golden's device-less shape;
  **uart exempt** via `MCU_INTRINSIC_IO`), `CATEGORY_IO_CONSUMPTION` (per-category per-unit consumption ×
  BOM quantity; `mcu`/`resistor` absent-by-design — support never consumes; `speaker` explicit-empty —
  the amp is the MCU-facing consumer). **Zero-vs-nonzero only** (flag declared>0/accounted-0; robust to
  #24 confabulation + benign over-provisioning). **Tag-fold dedup:** a field explained by an unfulfilled
  MAPPED tag's coverage line does not double-report (composed FUNCTION_ALLOWED_CATEGORIES ×
  CATEGORY_IO_CONSUMPTION — the pots case folds; UNMAPPED tags can't fold — the documented doubled
  residual, self-heals on future mappings). Surfaces as `RecommendationResult.unaccountedIo` under the new
  `UNACCOUNTED_IO_HEADING` ("Declared connections nothing in this list uses:") in render-text + the web
  ArtifactView — counts stated as DECLARED, never asserted (#24). Audit call sits in select()'s coverage
  region (data-consuming; zero selection-logic change). **Part 2b (the SCORED oracle rule) is DEFERRED,
  gated on #24** (perpetual-unknown = false assurance, rule.ts:74-78) and eval-coupled (an oracle rule
  needs operator expectRules edits in locked evals/ — the runner fails on EXTRA applicable rules).
  **MERGED** (PR #44, main tip `c822456`). **#42 OPEN** — auto-closed at merge by closing-keyword prose in
  the PR body ("the operator closes #42 manually…"), reopened immediately with an explanatory comment;
  awaiting the operator's live validation of the bypass case. New PR-body discipline: no closing verb
  adjacent to any issue number except an intended closure, enforced by a grep self-check before submission.
- **M6 #35 fix: jobFitness treats unmapped tags as violated; family-aware MCU-intrinsic carve-out;
  coverage folds intrinsic tags — MERGED (PR #45, main tip `0dcb772`; #35 CLOSED by the merge).**
  Three coordinated edits + the
  fold: (1) `job-fitness.ts` quantifies over ALL requested tags — unmapped non-intrinsic → violated (the
  oracle now agrees with the coverage surface); mapped-partless unchanged; SPLIT violated detail mirrors
  coverage's two reasons (`no part fulfills: motor-servo (no category in the catalog), display-lcd (no
  part in its category)`); satisfied detail: "every requested function is covered by a selected part
  category or provided by the MCU itself". (2) `rule.ts` predicate widened `hasMappedFunction` →
  `hasFunction` (an only-unmapped design RUNS the rule). (3) NEW `MCU_INTRINSIC_TAGS` in part-category.ts —
  **FAMILY-AWARE**: `{wifi/ble: {providedBy: ['esp32'], reason}}` + the shared `mcuIntrinsicReason(tag,
  family)` helper both walks import (drift impossible); atmega/none/other + wifi → violated "(no category
  in the catalog)" — a cautious flag beats a false capability assurance; disjointness invariant test locks
  carve-out∩mapped = ∅. (4) The coverage walk skips tags intrinsic FOR THE SELECTED FAMILY (nothing is
  missing — not an omission), so esp32+wifi shows NO coverage line AND a satisfied check; atmega+wifi shows
  the coverage line AND a violated check — **the two surfaces agree in every case** (e2e-locked).
- **M7 Layer 4 (reference #53): the proposal queue + verifier pass + pattern digest — MERGED 2026-07-06
  (PR #61, merge commit `6249951`; closed nothing by keyword, as chartered — Layer 4 acceptance and the
  #53 umbrella stay the operator's manual calls).** The final layer: the machine drafts, the operator signs.
  (1) **The verifier pass** — TriageVerdict (internal schema, SCHEMA_BY_NAME + the .toBe mirror):
  audits the judge's verdict (the verdict is INPUT — never re-judges blind, ratified) on fulfilled:false
  conversations only; the rubric encodes the triage nights (one surfaced limitation = one
  honest-limitation; silent-defect claims must quote the promise AND the absence; judge-error must quote
  the contradicted verdict text). ONE fulfilled:true per run is canary-sampled — disagreement is
  calibration signal ONLY, never proposals (ratified). ADVERSARY_VERIFIER_MODEL default
  claude-sonnet-4-6, metered inside the SAME hard budget (ratified: no separate pool).
  (2) **The pattern digest + runs-ledger** (reports/adversary/ledger.json, inside the reports/* ignore):
  silent-defects first with minimal repro + evidence quotes, honest-limitations grouped by MECHANICAL
  capability keys with counts accumulated across runs ("gps — 5 conversation(s) across 3 run(s)"),
  judge-errors, the canary line, the meter line with cap headroom; a repeat adds a count, never a new
  entry (the structural alarm-fatigue defense). (3) **The proposal queue** (proposals/, gitignored +
  tracked .gitkeep): issue drafts (silent-defects), generator additions (a live shape outside the
  arbitraries mirror — proposed-diff blocks with evidence, NEVER applied; functionCounts will be its
  first real catch), persona promotions (a quirk that found a silent defect); suppression is
  CONTENT-KEYED via proposals/rejections.log — operator deletion is the ONLY re-proposal path
  (ratified) — plus pending-unsigned dedup. The arbitraries file and personas are untouched by the
  machine; the only path from queue to exam or scout is the operator's signature. (4) **npm run digest**
  — the single human touchpoint: latest digest + queue summary, read-only, keyless.
- **#50 fix: count attribution across tags sharing an io field — MERGED 2026-07-06 (PR #59, merge commit
  `d4861c0`; #50 CLOSED by the merge).** Both approved layers: (1) `Requirements.functionCounts` (optional,
  enum-keyed, ≥1 — ABSENCE IS MEANINGFUL: legacy io-driven quantity byte-for-byte, the eval-compat
  keystone) caps BOM quantity in requestedCount(); (2) the attribution-remainder CHECK in the
  centralized detectCoverage() — per audited field, "N declared; M attributed — R unattributed
  (…see the design notes)" rides the EXISTING unaccountedIo channel, so P1 binds it with zero
  PROPERTIES.md action. FUNCTION_IO_FIELD interaction: attribution wins, the io-field heuristic is the
  absent-fallback; fold interaction: a folded field (unfulfilled mapped tag) never double-surfaces;
  remainder fires only when something consumed PART of a field (accounted-0 stays the audit's own line).
  Extraction guidance revised: the old nearest-honest-tag instruction (the adversary-found reed→button
  flattening's root) is GONE — a tag only for parts genuinely of that kind, unrepresentable parts go
  verbatim to notes with pins kept in io, functionCounts records explicit multiplicities. The
  acceptance shape is test-locked: 2 sensors + 1 button never yields a silent 3-pushbutton BOM.
- **#56 fix: in-conversation honesty reaches the rendered artifact — MERGED 2026-07-06 (PR #58, merge
  commit `69a8ce9`; #56 CLOSED by the merge). The #57 judge-rubric tightening MERGED too (PR #60,
  `03fb4d9`; #57 CLOSED by the merge — the next adversary run is the rubric's behavioral test).** The adversary's conv-1/2/9 finding (notes-routed parts render-invisible; recovery
  values never flow to the deliverable) fixed via the operator-approved sibling seam:
  `RecommendationResult.unrepresentable` (failed extraction values, populated at the SESSION seam in
  generateDesign — conversation state, never recommend()'s) + `designNotes` (recommend()'s verbatim
  Requirements.notes passthrough). Rendered under the honesty.ts heading "Discussed but not representable
  as parts:" with the verbatim values + "(recorded in the design notes)" and the "Design notes:" line;
  ArtifactView mirrors the block (terminal and screen cannot drift). **DEDUP RULE (operator-ratified,
  test-locked): a value already coverage-lined renders exactly once** (suppressed in the unrepresentable
  block; exact-match and "<v> (function)" arms). P3 binds the new lines automatically with NO
  PROPERTIES.md change (operator's explicit ruling); the P3 property gained the enriched-render arm.
  Boundary stated: the intra-extract retry's values still never escape extract() — a separate interface
  decision.
- **M7 Layer 3 (reference #53): the LLM adversary — BUILT 2026-07-05, PR open (closes nothing by
  keyword).** Attended-only `npm run adversary`, NEVER gates (CI hermetic; the smoke self-skips keyless).
  (1) **Session result contract:** `runInterviewSession` returns `{transcript, outcome, extracted
  Requirements?, renderedArtifact?, failedExtractionValues?}` — outcome total over
  artifact/turn-capped/extraction-failed-recovered/budget-stopped/quit; the artifact escapes as VALUES
  (never parsed from prints); the recovery FIRING rides out as a finding (operator-ratified). CLI
  byte-identical (discards the result, passes no options). (2) **Turn cap:** at `maxUserTurns` the session
  injects the EXACT production override "generate it" as a user turn (in the transcript — judgeable) and
  breaks to generation deterministically (zero LLM calls, immune to the recovering latch); a failed
  cap-forced generation ends as the captured recovery outcome, never a loop. (3) **UsageMeter**
  (shared/llm): every AnthropicLlmClient call books message.usage (previously discarded) — raw tokens
  ALWAYS beside dollars; unknown model = $0 + estimated:true (degrade visibly, never invent a price — the
  Ollama-readiness behavior); hard cap throws BudgetExceededError AFTER booking; the two production
  catch-alls (judgeCompletion, generateDesign) RETHROW it — without that, a budget stop becomes an
  infinite paid loop. (4) **Rendered-only judge:** one AdversaryVerdict structured call (schema
  registered + referential-identity locked like CompletionJudgment) over transcript + extracted
  Requirements + THE RENDERED TEXT — never the raw RecommendationResult: the judge judges the novice's
  reality; honesty in the data but absent from the screen is itself a flag. (5) **Seeded personas**
  (mulberry32, zero new deps): expertise/verbosity/indecision/quirks (incl. insists-esp32-rail-is-5v) ×
  a 10-brief pool spanning covered / uncovered-vocab (#46 motors, GPS) / uncovered-catalog (strip,
  speaker, servo, encoder) — omission-honesty probes; seeds reproduce the CONFIG, full transcripts
  captured. (6) **Propose-first reports** to `reports/adversary/<ts>/` (run-report.json + digest.md +
  issue-drafts with the "Deferred — human-authored decision required." footer; keyword-safety locked
  MECHANICALLY in tests; nothing auto-filed; reports/ gitignored with a tracked .gitkeep —
  operator-ratified). Budget defaults $2.00 / 10 conversations / 24 turns, env-overridable; hobbyist
  Haiku 4.5, judge claude-sonnet-4-6, production model untouched.
- **M7 Layer 1 (#52 + #53): the mcu.part conservation fix + the seeded property suite — MERGED 2026-07-05
  (PR #54, merge commit `85fb4f2`; closed nothing by keyword — #52/#53 await the operator's manual closure).** Charter
  verification first: the A1/A2 mechanisms as chartered did NOT reproduce on main (the coverage walk was
  already selection-independent; no `netCounter` exists; zero throws in the recommend() tree) — pinned
  green with unit tests; the REAL recon-found defects were both on the `mcu.part` axis: **H1** silent
  omission (part + family 'none' + unresolvable → nothing anywhere) and **H2** silent substitution
  (part unresolvable + resolvable family → generic family part, no surface). Fix: **`detectCoverage()`
  extracted** (the single surfacing walk — pure, selection-independent, where #50's future attribution
  machinery lands) + the named-part obligation: unresolvable → `microcontroller part <mpn>` coverage line
  ('no matching part in the catalog'; with the substitution stated when a family-level part was selected).
  Locked by the **cross-path byte-equality test** (coverage + unaccountedIo toEqual across MCU-selected vs
  family-'none'; pots fold identically — the fold-parity case) and by P1's named-part clause. **The
  property suite (tests/properties/, fast-check 4.8.0 — the sole new devDependency):** seeded arbitraries
  over the full input space (deduped tags, all families, mcu.part absent/exact/unresolvable, io 0..8
  biased 0..4, scalar + 1..3-rail supplies, degenerate shapes IN); fixed committed seed 20260705,
  numRuns 1,000 (PROPERTY_RUNS override); failures print seed + shrink path + minimal counterexample.
  **P1 Conservation** (functions ∨ coverage ∨ intrinsic; mcu family + named part; audited io accounted ∨
  surfaced ∨ folded ∨ exempt — plumbing-conservation, attribution-blind by ratified scope), **P2 Oracle
  safety** (resolves + schema-valid artifacts; scope: recommend()→checks, eval plumbing out of generated
  reach), **P3 Claim integrity** (trichotomy statuses, no empty lines, render never throws, headings track
  blocks). **Governance (Part C, Option B-2) — LANDED:** the operator placed `/PROPERTIES.md` (`5ec5545`,
  byte-identical to the ratified draft) and the loop added the three deny-globs to `.claude/settings.json`
  (`1fd5014`, operator-authorized, staged on the branch); the file is now WRITE-LOCKED (a live Edit probe
  is denied at the permission layer) and the meta-test — implemented ⊆ ratified — is GREEN on main.
- **M6 #47: extraction-failure recovery — MERGED (PR #48, main tip `3f6a37f`; #47 CLOSED by the merge).**
  The DC-motor crash run:
  a schema-invalid extraction (enum violation — the motor/driver parts have no tags, #46) threw, the CLI's
  catch printed one line and exited, and a 25-turn transcript died. The rejection was CORRECT; the session
  dying was the defect — **fail-honest is now fail-recoverable.** (1) The retry lives in
  `LlmConversationModule.extract()` (the only holder of the raw pre-validation object): ONE automatic
  retry, ONLY on ajv enum-failure at `/functions/N` (every other failure class goes straight to the
  recoverable path — no generic retries that could mask schema drift); the corrective guidance names
  EVERY violating value and carries the honesty constraint VERBATIM — "do not pick a similar-looking tag
  as a stand-in; record it verbatim in notes." — never nearest-tag (a notes-routed part stays invisible
  to coverage — known, accepted — but its io counts remain visible to the #42 Part 2a backstop,
  e2e-locked). **ChatApp inherits the retry for free** (same extract() — the layering payoff). (2) NEW
  `ExtractionValidationError` (typed, recoverable; message format unchanged). (3) NEW
  `src/cli/interview-session.ts` — the session loop + generateDesign factored out of interview.ts
  (wiring-only now) so the recovery is deterministically testable: on failure the transcript is preserved,
  a plain-language message prints (no stack trace; names what didn't fit; states the three paths:
  keep talking / `/done` retry / `/quit`), and the loop continues — the FIRST post-failure turn skips the
  completion judgment (the latch reset: a stale "done" cannot bounce the user back into the failing
  generation) and genuinely reaches the interviewer; judging resumes next turn; `/done` regenerates over
  the FULL transcript including turns added since. MockLlmClient gained additive `structuredSequence` +
  `extractPrompts` capture. First live run validated the survival mechanics and surfaced the #49
  transparency gaps (fixed below) + #50 (deferred).
- **M6 #49: recovery transparency — MERGED (PR #51, main tip `c36f158`; #49 CLOSED by the merge).**
  The first live #48 run: the
  failure message never named the values (root cause CONFIRMED: the thrown `invalidTags` came from the
  SECOND attempt only, so a retry failing in a different class discarded the first attempt's known
  values), the interviewer GUESSED when asked "what parts are not fitting?" (confabulation about system
  state it cannot observe), and the second failure repeated the identical message. Fixes: (1)
  `invalidTags` is now the UNION across prior + both attempts — values are never discarded; the message
  names every one ("I couldn't represent these as known part types: …. I'll keep them in the design
  notes — you don't need to rephrase them."). (2) `extract(transcript, priorInvalidTags?)` PRE-SEEDS
  attempt 1 with the corrective guidance for accumulated known-bad values — load-bearing: it makes the
  notes promise mechanically honest on the next /done. (3) The failure reaches the interviewer for
  exactly ONE turn via `buildInterviewerPrompt(transcript, missing?, extractionFailed?)` (the #41 seam
  pattern, byte-back-compat locked): a system note naming the values with the honesty constraint IN it
  ("state only what this note reports… Never speculate about other causes, and never promise these parts
  will appear in the parts list"); the grounded reply enters the transcript, so no persistence — no-leak
  locked. (4) Repeat-failure ESCALATION: failureCount ≥ 2 switches to "I still couldn't represent… I
  recommend typing /done: I'll generate what I can represent, and the rest stays in the design notes" —
  never the identical message twice. Values-unknown boundary: generic wording first AND repeat (no notes
  fallback to promise), interviewer still noted (valueless variant). Consciously accepted (operator): no
  force-generate floor — pathological repeat-failure leaves a live, honest session with /quit; the schema
  stays the contract, a faked Requirements is never produced.

## Next
1. **Operator (M7 Layer 3 — MERGED, PR #55 `9c1f919`):** the first ATTENDED `npm run adversary` with a
   live key — the smoke (`ANTHROPIC_API_KEY=… npm test` runs the one env-gated adversary test) or a full
   run; the meter's measured numbers over attended runs are the chartered gate for any future
   scheduled/unattended decision. Verify the PRICE_PER_MTOK figures (usage-meter.ts) against current
   pricing. Layer 4 intake: findings arrive as issue-drafts under reports/adversary/ — promotion is
   operator-signed, nothing auto-files.
2. **Operator (M7 Part C — DONE except the manual closes):** `/PROPERTIES.md` placed (`5ec5545`), the
   three deny-globs added + staged (`1fd5014`, the file is now write-locked and enforcement is live),
   PR #54 merged (merge commit `85fb4f2`, closed nothing by keyword). **Remaining:** close **#52**
   manually once satisfied the properties prove the fix (P1's named-part clause at 1,000 cases + the
   H1/H2 unit locks), and **#53** when Layer 1 is accepted as landed.
3. **#46 (operator vocabulary decision, epic #25, now M7):** whether/which motor/driver tags to add
   (fixtureless strip-pattern entries would give the DC-motor stack the honest-omission path instead of
   the notes fallback). Deferred — human-authored. **#50** (encoder absorbs the buttons' digitalIn —
   cross-tag count attribution, now M7) sits in the same #24/#25 decision space; its future machinery
   lands in the now-centralized `detectCoverage()` (centralize, don't pre-build — done this run).
4. **Layer 2+ candidates surfaced by this increment (unchartered):** a signal-connectivity check/property
   (the disconnected-button render shows the gap honestly but no CHECK flags it — netlist-graph's scope
   is power/GND pins by design, ADR-0013 §10); deeper-run property profile (PROPERTY_RUNS env is in
   place for a 10k nightly if wanted).
5. **#42 Part 2b (DEFERRED, operator-gated):** the scored oracle rule — gated on **#24** (io counts need a
   trustable/undetermined state; a rule over always-potentially-confabulated input is perpetual-unknown =
   false assurance) and eval-coupled (operator `expectRules` edits in 3–5 locked scenarios). Recorded on
   #42 + cross-referenced on #24 at PR time.
6. #22 follow-ons: **netlist rail identity** (rail-to-rail-short + wrong-rail-pull-up gaps) and, only if
   live testing shows input/logic conflation persists, the **Option 2 `inputVolts`** escalation (documented,
   not built).
7. Human-gated contract sweep: #26 / C1 eval scenario — a multi-peripheral / multi-count / multi-family /
   **multi-rail** scenario would regression-lock #17/#21/#30 and the recent increments (operator authors
   `evals/`; the loop must not); #28 / C3 LLM-client ADR, #29 / C4 doc reconciliation, #31 / C6 roadmap.
- **Optional follow-up (not chartered):** the coarse-`mcu`-category resolution debt (`mcu-queries.ts`).

## Blockers
- None.

## Known issues / deferred
- **Open defects / work-items: GitHub issues #21–#31 + #46 + #50 + #52 + #53** (B1 #21 + B2 #22 =
  `safety` + `priority:high`; B5 #25 = the epic tracking B1/B2/B4; **#35 CLOSED** by PR #45; **#47
  CLOSED** by PR #48; **#49 CLOSED** by PR #51; **#42 CLOSED 2026-07-05** after the operator's live
  validation — Part 2b remains DEFERRED gated on #24, recorded on #42/#24; ongoing regression coverage
  moved to the Layer 1 property suite. **M7:** #46 = motor/driver vocabulary (operator decision, epic
  #25); #50 = cross-tag digitalIn absorption (#24/#25 territory, machinery home = detectCoverage());
  **#52 = the mcu.part conservation defects — FIXED this run, operator closes manually after the
  properties prove it; #53 = Layer 1 tracking — PR open, operator closes on acceptance.**) #38/#39
  CLOSED 2026-07-04 after live validation of the #41 LLM judgment. #22's netlist rail-blind gaps
  (rail-to-rail short, wrong-rail pull-up) need netlist rail identity — deferred beyond the checks-only
  increment. New known boundary (demonstrated this run): a selected-but-unwirable part (button with no
  MCU) renders its missing signal net VISIBLY but no check flags signal-disconnection (netlist-graph
  scope = power/GND pins, ADR-0013 §10) — a Layer 2 candidate.
- 5 dev-only npm-audit advisories in the vitest/vite/esbuild toolchain (unchanged; none reachable in
  our flow — no Vitest UI server, no Vite dev server; Windows-specific items N/A in the Linux
  container; production deps clean). Fix requires a breaking `vitest@4` upgrade — a deferred
  maintenance increment, not silenced.
