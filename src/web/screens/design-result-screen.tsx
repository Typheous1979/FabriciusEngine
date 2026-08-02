// Design Result screen (Phase 1 UX Foundation) — the seven visibly-separated sections of the canonical
// DesignPresentationModel, in the same order as the text surface: selected parts, generated connections
// (with the standing unverified disclaimer), power connections not generated, requested items omitted,
// discussed-but-not-representable, structural checks, and what was NOT checked. Every heading and every
// wording arrives THROUGH the model (sourced from honesty.ts) — nothing is re-typed here, enforced by
// the boundaries guard test. Empty sections stay visible with an explicit empty state: "checked, none"
// reads differently from silence.

import type { DesignPresentationModel } from '../../presentation/presentation-model';
import { Button } from '../primitives/button';
import { Panel } from '../primitives/panel';
import { SectionHeading } from '../primitives/section-heading';
import { StatusBadge } from '../primitives/status-badge';
import { EmptyState } from '../primitives/empty-state';

export interface DesignResultScreenProps {
  model: DesignPresentationModel;
  headingRef?: (el: HTMLHeadingElement | null) => void;
  onBackToReview(): void;
}

export function DesignResultScreen({ model, headingRef, onBackToReview }: DesignResultScreenProps) {
  return (
    <section aria-label="Design result">
      <SectionHeading level={2} focusable headingRef={headingRef}>
        Design result
      </SectionHeading>

      {/* 1. Selected parts */}
      <Panel heading="Selected parts">
        {model.parts.length === 0 ? (
          <EmptyState />
        ) : (
          <>
            <table className="fx-table">
              <thead>
                <tr>
                  <th>MPN</th>
                  <th>Provider</th>
                  <th>Qty</th>
                  <th>Role</th>
                </tr>
              </thead>
              <tbody>
                {model.parts.map((line) => (
                  <tr key={`${line.mpn}:${line.provider}:${line.role}`}>
                    <td>{line.mpn}</td>
                    <td>{line.provider}</td>
                    <td>{line.quantity}</td>
                    <td>{line.role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {model.multiUnitNote !== undefined && <p className="fx-note">{model.multiUnitNote}</p>}
          </>
        )}
      </Panel>

      {/* 2. Generated connections — always accompanied by the standing unverified-suggestion line */}
      <Panel heading="Generated connections">
        <p className="fx-note">
          <em>{model.disclaimers.unverified}</em>
        </p>
        {model.connections.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="fx-plain-list" aria-label="nets">
            {model.connections.map((net) => (
              <li key={net.name}>
                <strong>{net.name}</strong>: {net.pins}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {/* 3. Withheld power ties (#22 fail-closed) — heading arrives via the model */}
      <Panel heading={model.headings.withheldPower}>
        {model.withheldPower.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="fx-plain-list" aria-label="withheld power connections">
            {model.withheldPower.map((w) => (
              <li key={w.endpoint}>
                <StatusBadge status={w.status} word={w.status === 'violated' ? 'not met' : 'not determined'} />{' '}
                <strong>{w.endpoint}</strong>: {w.reason}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {/* 4. Requested items omitted (coverage) */}
      <Panel heading={model.headings.omitted}>
        {model.omitted.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="fx-plain-list" aria-label="unmet requests">
            {model.omitted.map((unmet) => (
              <li key={unmet.request}>
                {unmet.request}: {unmet.reason}
              </li>
            ))}
          </ul>
        )}
        {model.unaccountedIo.length > 0 && (
          <>
            <SectionHeading level={3}>{model.headings.unaccountedIo}</SectionHeading>
            <ul className="fx-plain-list" aria-label="unaccounted io lines">
              {model.unaccountedIo.map((line) => (
                <li key={line.field}>
                  {line.request}: {line.reason}
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>

      {/* 5. Discussed but not representable (+ verbatim design notes) */}
      <Panel heading={model.headings.unrepresentable}>
        {model.unrepresentable.length === 0 && model.designNotes === undefined ? (
          <EmptyState />
        ) : (
          <>
            {model.unrepresentable.length > 0 && (
              <ul className="fx-plain-list" aria-label="unrepresentable values">
                {model.unrepresentable.map((v) => (
                  <li key={v}>
                    {v}
                    {model.headings.unrepresentableSuffix}
                  </li>
                ))}
              </ul>
            )}
            {model.designNotes !== undefined && (
              <p className="fx-note">
                {model.headings.designNotesLabel}
                {model.designNotes}
              </p>
            )}
          </>
        )}
      </Panel>

      {/* 6. Structural checks — tier-labeled, wording from the model */}
      <Panel heading={model.headings.checks}>
        <p className="fx-note">{model.disclaimers.checks}</p>
        {model.checks.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="fx-plain-list" aria-label="claims">
            {model.checks.map((c) => (
              <li key={c.id}>
                <strong>{c.tierLabel}</strong> check — {c.scope}: <StatusBadge status={c.status} word={c.statusWord} />
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {/* 7. What was not checked — the honest ceiling */}
      <Panel heading={model.headings.notChecked}>
        <p>{model.notChecked}</p>
      </Panel>

      <p>
        <Button onClick={onBackToReview} variant="quiet">
          Back to review
        </Button>
      </p>
    </section>
  );
}
