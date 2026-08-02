// Browser bootstrap (Phase 1 UX Foundation) — the composition root: loads the token contract + both
// theme value files (index.html's data-theme selects; cyberpunk is the default), wires the
// deterministic offline demo runtime into the shell, and mounts. This file (and demo/) is the only
// web code allowed to name concrete implementations or a concrete theme.

import { createRoot } from 'react-dom/client';
import { AppShell } from './app-shell';
import { buildDemoWebAppDependencies } from './demo/demo-runtime';
import './themes/contract.css';
import './themes/cyberpunk/theme.css';
import './themes/neutral/theme.css';

const rootEl = document.getElementById('root');
if (rootEl === null) {
  throw new Error('missing #root element');
}
createRoot(rootEl).render(<AppShell deps={buildDemoWebAppDependencies()} />);
