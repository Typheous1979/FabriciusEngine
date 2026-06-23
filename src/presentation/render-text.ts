// Plain-text renderer for a RecommendationResult — the CLI's artifact view. Produces a readable parts
// list + wiring, never a JSON dump. Section order, headings, and verdict wording MIRROR the React
// artifact view (src/web/artifact-view.tsx): Bill of Materials, then "Wiring suggestion" with the
// standing unverified-suggestion line, then the structural-checks block, then the nets — the same DOM
// order, so the terminal and the screen present the artifact identically. All honesty phrasing is
// sourced from ./honesty (one source of truth); this file never re-types a verdict word.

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

  // 2. Wiring suggestion — the standing honest-framing line is never dropped.
  lines.push('');
  lines.push('Wiring suggestion');
  lines.push(UNVERIFIED_SUGGESTION);

  // 3. Structural checks — tier-labeled verdicts in the shared honesty wording (ADR-0014).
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

  // 4. Nets — the wiring itself: "netname: component.pin — component.pin".
  lines.push('');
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

  return lines.join('\n');
}
