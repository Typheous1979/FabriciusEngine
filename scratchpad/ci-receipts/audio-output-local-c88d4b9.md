# Canonical gate receipt — feat/audio-output-hardware @ c88d4b9 (PR #91 head, post-adversary-rerun docs)

- **Commits:** `c88d4b9` (docs: clean adversary rerun record) on audited head `1cccd28`; product
  code unchanged since `16daa92` (ancestor-verified).
- **Command:** `env -u ANTHROPIC_API_KEY npm run ci:canonical` (keyless gate of record),
  devcontainer, 2026-08-03. **FINAL PASS (13.6 s)** — 964 passed | 28 skipped (95 files) · eval
  9/9 suiteMean 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
- **Adversary:** report `reports/adversary/2026-08-03T14-07-38-222Z/` — CLEAN on `1cccd28`
  (provenance by timing: 3 min after head commit, clean tree); Haiku 4.5 + Sonnet 4.6, 11/10
  conversations, ≈14 m 40 s, $1.1013 / $2.00; receipt appended to PR #91. Do not merge — the
  operator's final audio recheck (browser Tests A/B/C) is the remaining step.
