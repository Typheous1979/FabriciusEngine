// Report emitter (M2 increment 6). Pure: turns an EvalReport into a stable machine-JSON string and a
// human-readable table. The CLI prints these; nothing here touches the filesystem or process.

import type { EvalReport } from '../runner/run-eval';

export interface RenderedReport {
  json: string;
  table: string;
}

export function buildReport(report: EvalReport): RenderedReport {
  const machine = {
    mode: report.mode,
    status: report.status,
    scenarioCount: report.scenarioCount,
    suiteMean: report.suite?.meanScore ?? null,
    gatePassed: report.gate?.passed ?? null,
    selfConsistent: report.selfConsistent,
    notEvaluated: report.notEvaluated,
    exitCode: report.exitCode,
    archetypes: report.suite?.archetypes ?? [],
    outcomes: report.outcomes.map((o) => ({
      scenarioId: o.scenarioId,
      archetype: o.archetype,
      score: o.score.score,
      satisfied: o.score.satisfied,
      violated: o.score.violated,
      unknown: o.score.unknown,
      hardCapped: o.score.hardCapped,
    })),
    errors: report.errors,
  };

  const lines: string[] = [];
  lines.push(`Fabricius eval — ${report.banner}`);
  if (report.status === 'empty-oracle') {
    lines.push(`  ${report.banner}`);
  } else {
    lines.push('  scenario                        archetype            score   S/V/U   capped');
    for (const o of report.outcomes) {
      const s = o.score;
      const scoreStr = s.score === null ? '  n/a' : s.score.toFixed(3);
      lines.push(
        `  ${o.scenarioId.padEnd(30)}  ${o.archetype.padEnd(18)}  ${scoreStr.padStart(5)}   ` +
          `${s.satisfied}/${s.violated}/${s.unknown}     ${s.hardCapped ? 'YES' : 'no'}`,
      );
    }
  }
  for (const e of report.errors) {
    lines.push(`  ! ${e}`);
  }
  if (report.notEvaluated.length > 0) {
    lines.push(`  not evaluated in v1: ${report.notEvaluated.join(', ')}`);
  }

  return { json: JSON.stringify(machine, null, 2), table: lines.join('\n') };
}
