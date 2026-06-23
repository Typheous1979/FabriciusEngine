// ArtifactView — minimal, presentational render of the recommender's two artifacts (a BOM table +
// a wiring/netlist summary). No styling beyond structure: SPEC §4 fences out a designed/polished UI
// ("chat pane + rendered artifact only"). Pure function of its props; holds no state.

import type { RecommendationResult } from '../modules/recommend/recommender';
import {
  CLAIM_STATUS_WORD,
  STRUCTURAL_TIER_LABEL,
  CLAIMS_HEADING,
  CLAIMS_DISCLAIMER,
  UNVERIFIED_SUGGESTION,
} from '../presentation';

export interface ArtifactViewProps {
  result: RecommendationResult;
}

export function ArtifactView({ result }: ArtifactViewProps) {
  const { bom, netlist, claims } = result;
  return (
    <section aria-label="artifacts">
      <h2>Bill of Materials</h2>
      <table>
        <thead>
          <tr>
            <th>MPN</th>
            <th>Provider</th>
            <th>Qty</th>
            <th>Role</th>
          </tr>
        </thead>
        <tbody>
          {bom.lines.map((line) => (
            <tr key={`${line.mpn}:${line.provider}`}>
              <td>{line.mpn}</td>
              <td>{line.provider}</td>
              <td>{line.quantity}</td>
              <td>{line.role}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Wiring suggestion</h2>
      <p>
        <em>{UNVERIFIED_SUGGESTION}</em>
      </p>

      <section aria-label="validation claims">
        <h3>{CLAIMS_HEADING}</h3>
        <p>
          <small>{CLAIMS_DISCLAIMER}</small>
        </p>
        <ul aria-label="claims">
          {claims.map((c) => (
            <li key={c.verifierId}>
              <strong>{STRUCTURAL_TIER_LABEL}</strong> check — {c.scope}: {CLAIM_STATUS_WORD[c.status]}
            </li>
          ))}
        </ul>
      </section>

      <ul aria-label="nets">
        {netlist.nets.map((net) => (
          <li key={net.name}>
            <strong>{net.name}</strong>: {net.connections.map((c) => `${c.component}.${c.pin}`).join(' — ')}
          </li>
        ))}
      </ul>
    </section>
  );
}
