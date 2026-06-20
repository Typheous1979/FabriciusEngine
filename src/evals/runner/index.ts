// Barrel for the runner. Exports the pure run-eval core ONLY — never cli.ts, which has process
// side-effects and is the executable entrypoint reached solely via the npm scripts.

export * from './run-eval';
export * from './run-calibration';
