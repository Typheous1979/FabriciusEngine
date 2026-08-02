// Ambient typing for the ONE build-time variable the browser bundle reads. Declared narrowly and by
// hand rather than pulling in `vite/client` wholesale, so the type system states exactly what the
// browser is allowed to learn from its environment: which runtime was selected — and nothing else.
//
// There is deliberately no credential-shaped entry here. A provider key must never be readable from
// `import.meta.env`: Vite inlines those values into the shipped bundle.

interface ImportMetaEnv {
  /** 'local-live' selects the server-backed runtime; anything else selects the offline demonstration. */
  readonly VITE_FABRICIUS_RUNTIME?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
