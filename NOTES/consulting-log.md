# Consulting Log — Fabricius Engine

_Advisory standing guidance from working sessions. **This is NOT a contract file and NOT an ADR.**_
_Binding decisions live in `decisions/` (human-authored, write-locked). This log is loop-writable notes;_
_if anything here should become binding, promote it to a human-committed ADR._

Last updated: 2026-06-20.

---

## (a) The "not-an-electronics-expert" oracle strategy

The operator is not an EE, so the evaluation oracle is designed so **no human step ever requires
circuit judgment.** Every human action reduces to **citation-verification** or **calibration sign-off**.

- **Ground every rubric assertion in a named, cited reference design** (Adafruit Learn / SparkFun /
  Arduino docs / manufacturer datasheets + vendor HW-design guides). An assertion with no citation is a
  hard failure of the harness.
- **The human verifies the CITATION, not the circuit** — i.e. "does the cited page/datasheet actually
  state/show this?" — a reading task, not a design task. Prefer **quantitative** citations (Ohm's law,
  V_f/I_f, operating voltage) because they are easiest to verify.
- **Maximize the deterministic check fraction** (mechanical graph/value rules on the netlist/BOM,
  returning `satisfied | violated | unknown(data-absent)`); minimize the LLM-judge tier to genuine
  "appropriateness" questions only. The judge is never asked a holistic "is this correct?".
- **Residue that needs real EE expertise** (e.g. mixed-voltage level-shifting correctness) gets a
  **one-time expert consult** to ratify a fixed rule, or is declared **out of v1 scope** — it is *never*
  hand-waved into the judge. (Decoupling adequacy, signal integrity, thermal, holistic "will it work" =
  out of v1 scope per SPEC §4 / ADR-0002.)

## (b) The four oracle-integrity rules

1. **`evals/` authoring is human-commit-only.** Scenarios, rubrics+citations, calibration negatives, and
   thresholds are human-verified and human-committed into the write-locked `evals/`. The loop may only
   *draft* (into `eval-proposals/`, outside the lock) and the runner reads source-of-truth **only from
   `evals/`** — never from `eval-proposals/`.
2. **Deterministic tier maximized over the judge** (ADR-0004). A `violated` deterministic check
   hard-caps a scenario score; a good judge mean can never rescue a real mechanical failure.
3. **Scenario sets sized by ARCHETYPE coverage**, not a pooled count (golden / held-out generalization /
   calibration).
4. **Calibration must include mutation-derived negative controls** — deliberately-broken circuits made by
   mechanically mutating a known-good design (remove the current-limiting resistor, drop a pull-up, swap
   in a wrong-voltage part, cross VCC/GND) — to prove the judge *fails* bad designs, not just passes good
   ones.

## (c) Where the human's role changes (M2–M3)

Through M0–M1 the human role was light (citation-free deterministic plumbing). **M2–M3 is where the human
becomes an active oracle-author:** verifying citations and promoting loop-drafted scenarios/rubrics/
negatives into `evals/`, then running judge calibration and signing off precision/recall + ε. Plan for
this shift — the loop can build the *engine* unattended, but it stalls without the human-supplied *oracle
data* and calibration sign-off.

## (d) Standing cleanups (housekeeping, non-blocking)

- **Stale `/opt/homebrew/bin/gh` git credential helpers** — confirmed present (2026-06-20, read-only
  check) as **per-host** entries in `~/.gitconfig`:
  - `credential.https://github.com.helper = !/opt/homebrew/bin/gh auth git-credential`
  - `credential.https://gist.github.com.helper = !/opt/homebrew/bin/gh auth git-credential`

  `/opt/homebrew/bin/gh` is a **macOS Homebrew** path that does not exist in this Linux devcontainer
  (leaked from the host gitconfig). **Harmless today** — git falls through to the VS Code
  remote-containers credential helper (set in `/etc/gitconfig` and `~/.gitconfig`) and `gh auth status`
  is green. **Cleanup:** remove those two per-host helper lines from `~/.gitconfig` (or `git config
  --global --unset credential.https://github.com.helper` and the gist equivalent). Cosmetic; do when
  convenient.
- **Deferred `vitest@4` upgrade (dev-only).** The 5 npm-audit advisories are all in the
  vitest/vite/esbuild dev toolchain; the fix is a breaking `vitest@4` upgrade. Production deps (ajv,
  react, react-dom) = 0 vulnerabilities. None of the advisories is reachable in our flow (no Vitest UI
  server, no Vite dev server, Linux container). Deferred to a maintenance increment, not silenced. See
  PROGRESS.md "Known issues / deferred".
