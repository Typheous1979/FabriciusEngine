// Public surface of the web (React) module. Kept separate from the core barrel (src/index.ts) so the
// Node-side core never pulls in React/DOM. The web layer composes the core modules behind their
// interfaces; the core never depends on the web (ARCHITECTURE.md module boundaries).

export * from './artifact-view';
export * from './chat-app';
