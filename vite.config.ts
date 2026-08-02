// Vite config for the LOCAL web interface (Phase 1 UX Foundation): `npm run web` serves, `npm run
// web:build` bundles to dist/ (gitignored). Local-only — no deployment target, no env plumbing, no
// API keys (the browser runtime is the offline demo; a server-backed runtime is a future increment).
// Vitest keeps its own vitest.config.ts (it takes precedence for tests); JSX settings match it.

import { defineConfig } from 'vite';

export default defineConfig({
  esbuild: { jsx: 'automatic', jsxImportSource: 'react' },
  server: { open: false },
});
