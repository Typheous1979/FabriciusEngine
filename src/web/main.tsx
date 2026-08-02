// Browser bootstrap (Phase 1 UX Foundation; local runtime bridge) — the composition root: loads the
// token contract + both theme value files (index.html's data-theme selects; cyberpunk is the default),
// picks EXACTLY ONE runtime, and mounts. This file (and demo/ and server/) is the only web code allowed
// to name concrete implementations or a concrete theme.
//
// RUNTIME SELECTION IS EXPLICIT AND ONE-WAY. `VITE_FABRICIUS_RUNTIME=local-live` (set by the web:live
// supervisor for the Vite child) selects the server-backed runtime; anything else selects the offline
// demonstration. When local-live is selected and the server cannot be reached, the page shows the
// startup failure and offers a retry — it NEVER quietly mounts the demonstration instead. A demo that
// silently replaces a live engine would show the operator a fixed scenario while they believe they are
// looking at their own project; that is the single worst lie this interface could tell.
//
// The browser receives no key and asks for none: the credential lives only in the API server process.

import { createRoot, type Root } from 'react-dom/client';
import { AppShell } from './app-shell';
import { buildDemoWebAppDependencies } from './demo/demo-runtime';
import { buildServerWebAppDependencies, loadServerCapabilities } from './server/server-runtime';
import { StartupErrorScreen } from './screens/startup-error-screen';
import './themes/contract.css';
import './themes/cyberpunk/theme.css';
import './themes/neutral/theme.css';

const rootEl = document.getElementById('root');
if (rootEl === null) {
  throw new Error('missing #root element');
}
const root: Root = createRoot(rootEl);

const LIVE = 'local-live';
const selected = import.meta.env.VITE_FABRICIUS_RUNTIME;

async function mountLive(): Promise<void> {
  const caps = await loadServerCapabilities(window.fetch.bind(window));
  if (!caps.ok) {
    root.render(<StartupErrorScreen code={caps.code} detail={caps.message} onRetry={() => void mountLive()} />);
    return;
  }
  root.render(
    <AppShell
      deps={buildServerWebAppDependencies({
        fetchFn: window.fetch.bind(window),
        keyConfigured: caps.keyConfigured,
        model: caps.model,
      })}
    />,
  );
}

if (selected === LIVE) {
  void mountLive();
} else {
  root.render(<AppShell deps={buildDemoWebAppDependencies()} />);
}
