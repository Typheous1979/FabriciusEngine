// Public surface of the M2 eval-harness ENGINE (src/evals/). Loop-buildable, deterministic, fully
// testable with synthetic in-test fixtures. Kept OUT of the core barrel (src/index.ts) — the harness
// is tooling around the product, not part of the product runtime. The human-authored oracle DATA
// lives in the top-level, write-locked `evals/` and is never imported from here (the runner reads it
// from disk via the io/ layer, source-of-truth = `evals/` only).

export * from './attr/attribute-access';
export * from './checks';
export * from './scoring';
export * from './judge';
export * from './io';
export * from './runner';
export * from './mutator';
export * from './proposals';
