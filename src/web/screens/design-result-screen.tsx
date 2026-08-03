// Design Result screen (Phase 1 UX repair) — leads with the design STATUS summary (the signature
// instrument-cluster strip), then REQUIRED ACTIONS (what / why / next) whenever anything was withheld
// or omitted, then the content in novice-first order: Selected parts, Generated connections, Requested
// items omitted, Discussed-but-not-representable, Structural checks, What was not checked, and finally
// Advanced technical details (raw identifiers, full net list, providers — progressive disclosure).
// Every heading and honesty wording arrives THROUGH the model (sourced from honesty.ts); nothing is
// re-typed here, enforced by the boundaries guard test.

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
  const attention = model.status.overall !== 'ready-for-review';
  return (
    <section aria-label="Design result">
      <SectionHeading level={2} focusable headingRef={headingRef}>
        Design result
      </SectionHeading>

      {/* The design-status summary — overall state + the four counts, before everything. */}
      <section
        className="fx-status-strip"
        data-overall={model.status.overall}
        aria-label="design status summary"
      >
        <p className="fx-status-label">{model.status.label}</p>
        <dl className="fx-status-counts">
          <div>
            <dt>Selected parts</dt>
            <dd>{model.status.parts}</dd>
          </div>
          <div>
            <dt>Connections generated</dt>
            <dd>{model.status.connections}</dd>
          </div>
          <div>
            <dt>{model.headings.withheldPower}</dt>
            <dd>{model.status.withheld}</dd>
          </div>
          <div>
            <dt>Unresolved or omitted requests</dt>
            <dd>{model.status.omittedOrUnresolved}</dd>
          </div>
        </dl>
      </section>

      {/* Required actions — immediately after the summary, BEFORE the BOM, whenever anything needs it. */}
      {attention && model.requiredActions.length > 0 && (
        <Panel heading="Required actions" tone="attention">
          <ol className="fx-actions" aria-label="required actions">
            {model.requiredActions.map((a) => (
              <li key={a.what}>
                <p className="fx-action-what">{a.what}</p>
                <p className="fx-note">{a.whyItMatters}</p>
                <p className="fx-action-next">Next: {a.nextStep}</p>
              </li>
            ))}
          </ol>
        </Panel>
      )}

      <Panel heading="Selected parts">
        {model.parts.length === 0 ? (
          <EmptyState />
        ) : (
          <>
            <table className="fx-table">
              <thead>
                <tr>
                  <th>Part</th>
                  <th>Qty</th>
                  <th>Role</th>
                </tr>
              </thead>
              <tbody>
                {model.parts.map((line) => (
                  <tr key={`${line.mpn}:${line.provider}:${line.role}`}>
                    <td className="fx-tech">{line.mpn}</td>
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

      <Panel heading="Generated connections">
        <p className="fx-note">
          <em>{model.disclaimers.unverified}</em>
        </p>
        {model.connections.length === 0 ? (
          <EmptyState />
        ) : (
          <p>
            {model.status.connections} connection{model.status.connections === 1 ? '' : 's'} generated. The
            full wiring list, pin by pin, is under Advanced technical details below.
          </p>
        )}
      </Panel>

      {/* Engaged power chains: voltage compatibility is NEVER presented as current, thermal, or
          battery-life sufficiency (operator Test A — the distinction must be on-screen, not only in
          the text render). */}
      {model.powerChainNote !== undefined && <p className="fx-note">{model.powerChainNote}</p>}

      {/* Audio output (#68/#85 slice 2) — audio-engaged designs only: the exact resolved pair, the
          signal path, and the verified catalog relationships, always beside the tone-only capability
          boundary and the audio not-checked ceiling. Wording arrives through the model (honesty.ts). */}
      {model.audio !== undefined && (
        <Panel heading={model.audio.heading} tone={model.audio.status !== 'satisfied' ? 'attention' : undefined}>
          {model.audio.resolved !== undefined ? (
            <dl className="fx-kv">
              <dt>Amplifier</dt>
              <dd>{model.audio.resolved.amplifier}</dd>
              <dt>Speaker</dt>
              <dd>{model.audio.resolved.speaker}</dd>
              <dt>Signal path</dt>
              <dd>{model.audio.resolved.signalPath}</dd>
              <dt>Speaker impedance</dt>
              <dd>{model.audio.resolved.speakerImpedance}</dd>
              <dt>Supply voltage</dt>
              <dd>{model.audio.resolved.supplyRelationship}</dd>
              <dt>Output power</dt>
              <dd>{model.audio.resolved.outputPowerRelationship}</dd>
              <dt>Application network</dt>
              <dd>
                <ul className="fx-plain-list" aria-label="audio application network">
                  {model.audio.resolved.supportComponents.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </dd>
              <dt>Control pins</dt>
              <dd>{model.audio.resolved.controlStates.join(' · ')}</dd>
            </dl>
          ) : (
            <ul className="fx-plain-list" aria-label="audio path unresolved">
              {model.audio.unresolved.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
          <p className="fx-note">{model.audio.capabilityNote}</p>
          <p className="fx-note">{model.audio.notCheckedNote}</p>
        </Panel>
      )}

      {/* Withheld power ties — plainly named; part first, raw endpoint in the advanced section. */}
      <Panel heading={model.headings.withheldPower} tone={model.withheldPower.length > 0 ? 'attention' : undefined}>
        {model.withheldPower.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="fx-plain-list" aria-label="withheld power connections">
            {model.withheldPower.map((w) => (
              <li key={w.endpoint}>
                <StatusBadge status={w.status} word={w.status === 'violated' ? 'not met' : 'not determined'} />{' '}
                <strong>{w.partLabel}</strong>: {w.reason}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel heading={model.headings.omitted} tone={model.omitted.length > 0 ? 'attention' : undefined}>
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

      <Panel heading={model.headings.unrepresentable} variant="quiet">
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

      <Panel heading={model.headings.checks} variant="quiet">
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

      <Panel heading={model.headings.notChecked} variant="quiet">
        <p>{model.notChecked}</p>
      </Panel>

      {/* Progressive disclosure: raw identifiers, pin-level nets, providers, withheld endpoints. */}
      <details className="fx-advanced">
        <summary>Advanced technical details</summary>
        <SectionHeading level={3}>Wiring, pin by pin</SectionHeading>
        <ul className="fx-plain-list fx-tech" aria-label="nets">
          {model.connections.map((net) => (
            <li key={net.name}>
              <strong>{net.name}</strong>: {net.pins}
            </li>
          ))}
        </ul>
        {model.withheldPower.length > 0 && (
          <>
            <SectionHeading level={3}>Withheld endpoints</SectionHeading>
            <ul className="fx-plain-list fx-tech" aria-label="withheld endpoints">
              {model.withheldPower.map((w) => (
                <li key={w.endpoint}>
                  {w.endpoint} — {w.partLabel}
                </li>
              ))}
            </ul>
          </>
        )}
        <SectionHeading level={3}>Part sources</SectionHeading>
        <ul className="fx-plain-list fx-tech" aria-label="part sources">
          {model.parts.map((line) => (
            <li key={`${line.mpn}:${line.provider}`}>
              {line.mpn} — provider: {line.provider}
            </li>
          ))}
        </ul>
      </details>

      <p>
        <Button onClick={onBackToReview} variant="quiet">
          Back to review
        </Button>
      </p>
    </section>
  );
}
