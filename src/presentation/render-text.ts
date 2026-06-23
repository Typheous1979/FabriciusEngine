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
} from './honesty';

const INDENT = '  ';

/** Render a RecommendationResult as plain text. Pure: no IO, no color, no side effects. */
export function renderArtifactText(result: RecommendationResult): string {
  const { bom, netlist, claims } = result;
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

  // 2. Wiring suggestion — the standing honest-framing line AND the nets, cohering under one heading so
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
