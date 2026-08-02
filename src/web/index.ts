// Public surface of the web (React) module. Kept separate from the core barrel (src/index.ts) so the
// Node-side core never pulls in React/DOM. The web layer composes the core modules behind the injected
// WebAppDependencies boundary; the core never depends on the web (ARCHITECTURE.md module boundaries).
// Phase 1 UX Foundation: ChatApp and ArtifactView are RETIRED — ChatApp's single-shot flow evolved into
// the three-state AppShell; ArtifactView's rendering evolved into DesignResultScreen over the canonical
// presentation model (which also fixed the missing withheld-power section).

export * from './app-dependencies';
export * from './app-state';
export * from './app-shell';
export * from './screens/conversation-screen';
export * from './screens/requirements-review-screen';
export * from './screens/design-result-screen';
export * from './primitives/button';
export * from './primitives/panel';
export * from './primitives/status-badge';
export * from './primitives/section-heading';
export * from './primitives/text-input';
export * from './primitives/empty-state';
