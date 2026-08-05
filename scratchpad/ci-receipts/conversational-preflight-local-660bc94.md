# Post-rerun receipts — feat/conversational-preflight @ 660bc94 (PR #95, docs on audited ab20bd6)

- **Commits:** product `ab20bd6` (ancestor-verified: HEAD `660bc94` is docs-only on it); docs
  `660bc94` records the clean rerun.
- **Adversary rerun:** `reports/adversary/2026-08-04T15-04-30-363Z/` **CLEAN on `ab20bd6`** —
  Haiku 4.5 + Sonnet 4.6, 11/10 conversations, ≈16 m 46 s, $1.4604/$2.00, complete; clean tree, no
  later commits; no secret, authorization data or protected env value. Receipt = PR #95 comment
  5181242311.
- **Blocker closed, measured with the product's own classifier over every assistant turn:**
  **2 unauthorized-assurance sentences on `2f6f9e9` → 0 on `ab20bd6`**; neutral replacement present
  twice. The prior run had a SECOND leak beyond the reported quote (conv 11, "…those 3.3 volt GPIO
  pins, which is fine") — the seam caught the class, not just the instance. The quote and its
  equivalents appear nowhere in text, transcripts, notes, review or artifacts.
- **Replacements hit assurance, not findings:** conv 2 t14 and conv 10 t16 both kept their
  surrounding explanations and questions intact.
- **Regression scan:** 0 inferred identities · 0 fallback-derived part-specific limits · 0 invented
  rails/conversion wording · 0 MCU→speaker or unsupported power ties · 0 inaccessible-evidence
  requests · 0 repeated semantic questions · **0 turn-caps** (11/11 artifacts) · no premature
  Ready/Design Result · withholding intact in 10 conversations. The one placeholder-shaped string
  is the designed user-supplied-label exception ("passive speaker (two-wire, impedance TBD)").
- **Live-coverage limitations (stated, not papered over):** exercised live = assurance
  normalization, family-only controller, tentative fallback, deadlock behavior (none occurred).
  NOT exercised live = proven incompatibility, proven-compatible path, exact part with unmodeled
  path, explicit regulator refusal. No paid coverage of the API `handleTurn` preflight lifecycle —
  the standing #86 gap (comment 5180454258).
- **Judge errors:** 3, calibration-only (tag-naming clarifier).
- **acceptance:keyless:** **24/24 PASS (13.6 s)**.
- **ci:canonical:** **PASS (14.9 s)** — 1182 passed | 28 skipped (106 files) · eval 9/9 suiteMean
  1.000 · smoke 7/7 · properties 4/4 seed 20260705.
- **Remaining:** the four-lifecycle manual browser walkthrough. **Do not merge.**
