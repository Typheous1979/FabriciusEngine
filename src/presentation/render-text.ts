// Plain-text renderer for a RecommendationResult — the CLI's artifact view. Produces a readable parts
// list + wiring, never a JSON dump. Section order, headings, and verdict wording MIRROR the React
// artifact view (src/web/artifact-view.tsx): Bill of Materials, then "Wiring suggestion" (the standing
// unverified-suggestion line AND the nets, cohering under one heading), then the structural-checks block
// LAST — the same order on screen and in the terminal, so the two surfaces cannot drift, and the wiring
// is never read as the output of the checks. All honesty phrasing is sourced from ./honesty (one source
// of truth); this file never re-types a verdict word.

import type { RecommendationResult } from '../modules/recommend/recommender';
import {
  CLAIM_STATUS_WORD,
  STRUCTURAL_TIER_LABEL,
  CLAIMS_HEADING,
  CLAIMS_DISCLAIMER,
  UNVERIFIED_SUGGESTION,
  COVERAGE_HEADING,
  UNACCOUNTED_IO_HEADING,
  MULTI_UNIT_NOTE,
  UNREPRESENTABLE_HEADING,
  UNREPRESENTABLE_SUFFIX,
  DESIGN_NOTES_LABEL,
  POWER_WITHHELD_HEADING,
} from './honesty';

const INDENT = '  ';

/** Render a RecommendationResult as plain text. Pure: no IO, no color, no side effects. */
export function renderArtifactText(result: RecommendationResult): string {
  const { bom, netlist, claims, coverage, unaccountedIo } = result;
  const lines: string[] = [];

  // 1. Bill of Materials — a readable parts list.
  lines.push('Bill of Materials');
  if (bom.lines.length === 0) {
    lines.push(`${INDENT}(no parts)`);
  } else {
    for (const line of bom.lines) {
      lines.push(`${INDENT}${line.quantity}× ${line.mpn} (${line.provider}) — ${line.role}`);
    }
  }
  // Honest-aggregate note (#2): shown only when a BOM line's quantity exceeds the number of that MPN
  // actually wired (count > 0 guards against minimal fixtures with no components) — i.e. a multi-unit part
  // whose wiring is shown for one representative. Unmissable: it sits directly under the parts list.
  const wiredCount = (mpn: string): number => netlist.components.filter((c) => c.mpn === mpn).length;
  if (bom.lines.some((line) => wiredCount(line.mpn) > 0 && line.quantity > wiredCount(line.mpn))) {
    lines.push(`${INDENT}${MULTI_UNIT_NOTE}`);
  }

  // 2. Coverage — requested capabilities with no matching catalog part: OMITTED, never substituted (#1).
  if (coverage.length > 0) {
    lines.push('');
    lines.push(COVERAGE_HEADING);
    for (const unmet of coverage) {
      lines.push(`${INDENT}- ${unmet.request}: ${unmet.reason}`);
    }
  }

  // 2b. Unaccounted io (#42 Part 2a) — declared io counts nothing selected accounts for: the backstop
  //     for requirements that arrive only as counts. Counts are extraction-DECLARED, never asserted as
  //     truth (#24) — the per-line wording carries that two-sidedness. Shown only when non-empty.
  if (unaccountedIo.length > 0) {
    lines.push('');
    lines.push(UNACCOUNTED_IO_HEADING);
    for (const line of unaccountedIo) {
      lines.push(`${INDENT}- ${line.request}: ${line.reason}`);
    }
  }

  // 2c. In-conversation honesty (#56) — parts discussed but not representable as tags: the recovery
  //     path's failed extraction values (session-supplied `unrepresentable`, mechanical) and the
  //     extraction's own notes (`designNotes`, prose). DEDUP RULE (operator-ratified): a value already
  //     surfaced as a coverage line renders exactly once — suppressed here, never double-listed.
  const unrepresentable = (result.unrepresentable ?? []).filter(
    (v) => !coverage.some((c) => c.request === v || c.request === `${v} (function)`),
  );
  const designNotes = result.designNotes;
  if (unrepresentable.length > 0 || (designNotes !== undefined && designNotes !== '')) {
    lines.push('');
    lines.push(UNREPRESENTABLE_HEADING);
    for (const v of unrepresentable) {
      lines.push(`${INDENT}- ${v}${UNREPRESENTABLE_SUFFIX}`);
    }
    if (designNotes) {
      lines.push(`${INDENT}${DESIGN_NOTES_LABEL}${designNotes}`);
    }
  }

  // 3. Wiring suggestion — the standing honest-framing line AND the nets, cohering under one heading so
  //    the wiring reads as the suggestion it is, not as the output of the structural checks below.
  lines.push('');
  lines.push('Wiring suggestion');
  lines.push(UNVERIFIED_SUGGESTION);
  if (netlist.nets.length === 0) {
    lines.push(`${INDENT}(no connections)`);
  } else {
    for (const net of netlist.nets) {
      const pins =
        net.connections.length === 0
          ? '(no pins)'
          : net.connections.map((c) => `${c.component}.${c.pin}`).join(' — ');
      lines.push(`${INDENT}${net.name}: ${pins}`);
    }
  }

  // 3b. Power connections not generated (#22, fail-closed power safety) — power ties the recommender
  //     WITHHELD because the endpoints' voltage domains are proven incompatible (violated) or the
  //     deciding voltage data is absent (unknown). A distinct novice-visible section that names the
  //     component, the mismatch, and what would resolve it (via the per-line reason) — never
  //     "safe"/"validated"/"electrically correct". Conservation (P1): a withheld tie is surfaced here,
  //     never silently dropped. Shown only when non-empty (field omitted otherwise).
  const withheldPower = result.withheldPower ?? [];
  if (withheldPower.length > 0) {
    lines.push('');
    lines.push(POWER_WITHHELD_HEADING);
    for (const w of withheldPower) {
      lines.push(`${INDENT}- ${w.destComponent}.${w.destPin}: ${w.reason}; connection not generated.`);
    }
  }

  // 3. Structural checks — tier-labeled verdicts in the shared honesty wording (ADR-0014), rendered
  //    LAST so the wiring above is never read as the output of these checks.
  lines.push('');
  lines.push(CLAIMS_HEADING);
  lines.push(CLAIMS_DISCLAIMER);
  if (claims.length === 0) {
    lines.push(`${INDENT}(no checks run)`);
  } else {
    for (const claim of claims) {
      lines.push(`${INDENT}- ${STRUCTURAL_TIER_LABEL} check — ${claim.scope}: ${CLAIM_STATUS_WORD[claim.status]}`);
    }
  }

  return lines.join('\n');
}
