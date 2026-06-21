// ArtifactView — minimal, presentational render of the recommender's two artifacts (a BOM table +
// a wiring/netlist summary). No styling beyond structure: SPEC §4 fences out a designed/polished UI
// ("chat pane + rendered artifact only"). Pure function of its props; holds no state.

import type { RecommendationResult, ValidationClaim } from '../modules/recommend/recommender';

export interface ArtifactViewProps {
  result: RecommendationResult;
}

// Render a claim's status as plain words — never a bare checkmark or the word "validated" (ADR-0014
// tier-labeling invariant): a green verdict means "passed the structural check we ran", not "this
// design is correct or safe".
const CLAIM_STATUS_WORD: Record<ValidationClaim['status'], string> = {
  satisfied: 'passed',
  violated: 'failed',
  unknown: 'not determined',
};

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
        <em>Unverified suggestion — not an electrically-checked schematic.</em>
      </p>

      <section aria-label="validation claims">
        <h3>Checks run</h3>
        <p>
          <small>
            These are <strong>structural checks only</strong> — not an electrical-correctness or safety
            check.
          </small>
        </p>
        <ul aria-label="claims">
          {claims.map((c) => (
            <li key={c.verifierId}>
              <strong>Structural</strong> check — {c.scope}: {CLAIM_STATUS_WORD[c.status]}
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
