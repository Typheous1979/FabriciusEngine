# Acceptance + canonical receipts — feat/operator-acceptance-keyless @ af99447 (PR #92)

- **Commit:** `af99447` "test(acceptance): keyless Playwright browser-acceptance tier over the
  real stack (#86 slice 2, #89-governed)" — 36 files, +1427/−3; zero changes under `src/`;
  `evals/`, CLAUDE.md, policy surfaces untouched (ci.yml edited as the operator directed).
- **acceptance:install:** pinned `@playwright/test` 1.62.1 Chromium installed. The devcontainer
  lacked Chromium's SYSTEM libraries (no root available): validated this session via user-space
  extracted Debian packages (`apt-get download` + `dpkg-deb -x` into ~/.cache/pw-libs,
  LD_LIBRARY_PATH shim). `.devcontainer/Dockerfile` now installs them for future rebuilds.
- **acceptance:keyless:** `env -u ANTHROPIC_API_KEY npm run acceptance:keyless` — **8/8 PASS
  (6.9 s)**, Chromium, 1 worker, 0 retries: a-no-key · b-pending-turn · c-power-valid ·
  d-power-direct · e-audio-tone · f-audio-direct · g-audio-mp3 · h-failed-retry. No failure
  evidence emitted (all green). Credential guard separately PROVEN: a set ANTHROPIC_API_KEY makes
  the harness exit 1 with a names-only message.
- **ci:canonical:** `env -u ANTHROPIC_API_KEY npm run ci:canonical` (keyless gate of record,
  devcontainer, 2026-08-03) — **FINAL PASS (14.6 s)**: 983 passed | 28 skipped (95 files) ·
  eval 9/9 suiteMean 1.000 · smoke 7/7 · properties 4/4 seed 20260705.
- **#89 governance:** GitHub Actions cannot execute — the hosted acceptance check is NOT claimed
  passed. Merge requires these receipts + explicit operator approval. **Paid/adversary WAIVED by
  scope (test infrastructure only). Do not merge.**
