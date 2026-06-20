// Proposal writer (M2 increment 9). Stages loop drafts into the UNLOCKED top-level eval-proposals/.
// It ONLY ever appends PROPOSALS_DIRNAME ('eval-proposals') to the root, so it can never write into the
// write-locked oracle dir evals/. (Node fs is not permission-gated, so this invariant is enforced in
// code + asserted by a test.) The runner reads source-of-truth from evals/ only, so these drafts have
// ZERO effect on any score until a human verifies each citation and promotes them.

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PROPOSALS_DIRNAME } from '../io/loaders';
import { citationRefString } from './citation';
import type { ProposalBundle } from './draft-types';

export function proposalsDir(root: string): string {
  return path.join(root, PROPOSALS_DIRNAME);
}

export interface WriteResult {
  dir: string;
  files: string[];
}

export function writeProposalBundles(root: string, bundles: readonly ProposalBundle[]): WriteResult {
  const dir = proposalsDir(root);
  // Defensive: never let a refactor point the writer at the oracle dir.
  if (path.basename(dir) !== PROPOSALS_DIRNAME) {
    throw new Error(`proposal writer target must be ${PROPOSALS_DIRNAME}/, got ${dir}`);
  }
  const files: string[] = [];

  const emit = (sub: string, name: string, data: unknown): void => {
    const subdir = path.join(dir, sub);
    mkdirSync(subdir, { recursive: true });
    const file = path.join(subdir, name);
    writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
    files.push(file);
  };

  for (const bundle of bundles) {
    for (const scenario of bundle.scenarios) {
      emit('scenarios', `${scenario.id}.json`, scenario);
    }
    for (const rubric of bundle.rubrics) {
      // Attach the compact citationRef so a human can copy the runtime (JudgeAssertion) shape directly.
      const annotated = {
        scenarioId: rubric.scenarioId,
        assertions: rubric.assertions.map((a) => ({ ...a, citationRef: citationRefString(a.citation) })),
      };
      emit('rubrics', `${rubric.scenarioId}.json`, annotated);
    }
    for (const control of bundle.negativeControls) {
      emit('calibration', `${control.id}.json`, control);
    }
  }

  return { dir, files };
}
