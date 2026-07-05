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
  COVERAGE_HEADING,
  UNACCOUNTED_IO_HEADING,
  MULTI_UNIT_NOTE,
  UNREPRESENTABLE_HEADING,
  UNREPRESENTABLE_SUFFIX,
  DESIGN_NOTES_LABEL,
} from '../presentation';

export interface ArtifactViewProps {
  result: RecommendationResult;
}

export function ArtifactView({ result }: ArtifactViewProps) {
  const { bom, netlist, claims, coverage, unaccountedIo } = result;
  const wiredCount = (mpn: string): number => netlist.components.filter((c) => c.mpn === mpn).length;
  const hasAggregate = bom.lines.some((line) => wiredCount(line.mpn) > 0 && line.quantity > wiredCount(line.mpn));
  // #56: the same dedup rule as the text renderer — a value already coverage-lined renders exactly once.
  const unrepresentable = (result.unrepresentable ?? []).filter(
    (v) => !coverage.some((c) => c.request === v || c.request === `${v} (function)`),
  );
  const hasUnrepresentable = unrepresentable.length > 0 || !!result.designNotes;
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
      {hasAggregate && (
        <p>
          <small>{MULTI_UNIT_NOTE}</small>
        </p>
      )}

      {coverage.length > 0 && (
        <section aria-label="coverage">
          <h3>{COVERAGE_HEADING}</h3>
          <ul aria-label="unmet requests">
            {coverage.map((unmet) => (
              <li key={unmet.request}>
                {unmet.request}: {unmet.reason}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* #42 Part 2a: declared io counts nothing selected accounts for — the backstop for requirements
          that arrive only as counts. Same guarded-section pattern as coverage; heading from the shared
          honesty source so the terminal and the screen cannot drift. */}
      {unaccountedIo.length > 0 && (
        <section aria-label="unaccounted io">
          <h3>{UNACCOUNTED_IO_HEADING}</h3>
          <ul aria-label="unaccounted io lines">
            {unaccountedIo.map((line) => (
              <li key={line.field}>
                {line.request}: {line.reason}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* #56: in-conversation honesty — failed extraction values + the design notes, mirrored from the
          text renderer (same heading, same dedup) so the terminal and the screen cannot drift. */}
      {hasUnrepresentable && (
        <section aria-label="unrepresentable">
          <h3>{UNREPRESENTABLE_HEADING}</h3>
          <ul aria-label="unrepresentable values">
            {unrepresentable.map((v) => (
              <li key={v}>
                {v}
                {UNREPRESENTABLE_SUFFIX}
              </li>
            ))}
          </ul>
          {result.designNotes && (
            <p>
              <small>
                {DESIGN_NOTES_LABEL}
                {result.designNotes}
              </small>
            </p>
          )}
        </section>
      )}

      <h2>Wiring suggestion</h2>
      <p>
        <em>{UNVERIFIED_SUGGESTION}</em>
      </p>

      <ul aria-label="nets">
        {netlist.nets.map((net) => (
          <li key={net.name}>
            <strong>{net.name}</strong>: {net.connections.map((c) => `${c.component}.${c.pin}`).join(' — ')}
          </li>
        ))}
      </ul>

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
    </section>
  );
}
