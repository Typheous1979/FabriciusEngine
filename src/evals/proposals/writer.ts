// Proposal writer (redesign increment 7). Stages loop drafts into the UNLOCKED top-level
// eval-proposals/: a rule-statements file (the one-time-review surface), per-scenario drafts (with
// expectRules), and negative controls. It ONLY ever appends PROPOSALS_DIRNAME, so it can never write
// into the write-locked oracle dir evals/ (Node fs is not permission-gated — invariant enforced in
// code + asserted by a test). The runner reads source-of-truth from evals/ only, so drafts have ZERO
// effect on any score until a human verifies + promotes them.

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PROPOSALS_DIRNAME } from '../io/loaders';
import type { ProposalBundle, RuleStatementDraft } from './draft-types';

export function proposalsDir(root: string): string {
  return path.join(root, PROPOSALS_DIRNAME);
}

export interface WriteResult {
  dir: string;
  files: string[];
}

export function writeProposals(
  root: string,
  rules: readonly RuleStatementDraft[],
  bundles: readonly ProposalBundle[],
): WriteResult {
  const dir = proposalsDir(root);
  // Defensive: never let a refactor point the writer at the oracle dir.
  if (path.basename(dir) !== PROPOSALS_DIRNAME) {
    throw new Error(`proposal writer target must be ${PROPOSALS_DIRNAME}/, got ${dir}`);
  }
  const files: string[] = [];

  const emit = (rel: string, data: unknown): void => {
    const file = path.join(dir, rel);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
    files.push(file);
  };

  emit('rules.json', rules);
  for (const bundle of bundles) {
    for (const scenario of bundle.scenarios) {
      emit(path.join('scenarios', `${scenario.id}.json`), scenario);
    }
    for (const control of bundle.negativeControls) {
      emit(path.join('calibration', `${control.id}.json`), control);
    }
  }

  return { dir, files };
}
