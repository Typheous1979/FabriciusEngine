// Vite config for the LOCAL web interface (Phase 1 UX Foundation): `npm run web` serves, `npm run
// web:build` bundles to dist/ (gitignored). Local-only — no deployment target, no env plumbing, no
// API keys (the browser runtime is the offline demo; a server-backed runtime is a future increment).
// Vitest keeps its own vitest.config.ts (it takes precedence for tests); JSX settings match it.
//
// Dev-server binding is DELIBERATELY fixed (source of truth here — no CLI flags needed):
//   - host 0.0.0.0: reachable from the HOST browser through the dev container's forwarded port
//     (.devcontainer/devcontainer.json forwards 5176, labeled "Fabricius Web").
//   - port 5176 + strictPort: a FIXED port. If it is occupied, vite FAILS CLEARLY instead of
//     silently drifting to another port — dynamic fallbacks break forwarding and operator
//     instructions. Never kill the occupying process automatically; identify it and hand back.

import { defineConfig } from 'vite';

export default defineConfig({
  esbuild: { jsx: 'automatic', jsxImportSource: 'react' },
  server: {
    host: '0.0.0.0',
    port: 5176,
    strictPort: true,
    open: false, // the browser opens on the HOST via the dev container's onAutoForward, not from inside
    proxy: {
      // The local runtime bridge: the browser calls same-origin /api/* and Vite forwards to the
      // loopback API server. The API server itself is NOT reachable from the host — it binds
      // 127.0.0.1 only — and it sets NO CORS headers, because nothing cross-origin ever reaches it.
      // The provider key lives in that server's process and never enters this dev server's
      // environment (npm run web:live scrubs it from the Vite child).
      '/api': {
        target: 'http://127.0.0.1:5177',
        changeOrigin: false,
      },
    },
  },
});
