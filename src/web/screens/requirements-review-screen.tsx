// Requirements Review screen (Phase 1 UX repair) — reorganized around: Needs clarification (BLOCKING
// items FIRST), What Fabricius understood (novice terms first, enums as secondary technical detail),
// Your words (verbatim user input ONLY), Design notes (synthesized — truthful provenance, never mixed),
// then Confirm and generate. Generation is disabled with the reason rendered BESIDE the action (no
// tooltip), and "This is not my project" hands the flow back to conversation. Consumes the
// presentation model only — no domain re-derivation.

import type { RequirementsReviewModel } from '../../presentation/presentation-model';
import { NOT_MY_PROJECT_ACTION } from '../ui-copy';
import { Button } from '../primitives/button';
import { Panel } from '../primitives/panel';
import { SectionHeading } from '../primitives/section-heading';
import { EmptyState } from '../primitives/empty-state';

export interface RequirementsReviewScreenProps {
  model: RequirementsReviewModel;
  busy: boolean;
  error?: string;
  /** Non-empty => generation is blocked; rendered verbatim beside the disabled action. */
  blockReason?: string;
  headingRef?: (el: HTMLHeadingElement | null) => void;
  onBack(): void;
  onNotMyProject(): void;
  onGenerate(): void;
}

export function RequirementsReviewScreen({
  model,
  busy,
  error,
  blockReason,
  headingRef,
  onBack,
  onNotMyProject,
  onGenerate,
}: RequirementsReviewScreenProps) {
  const blocked = blockReason !== undefined;
  return (
    <section aria-label="Requirements review">
      <SectionHeading level={2} focusable headingRef={headingRef}>
        Requirements review
      </SectionHeading>

      {/* BLOCKING unresolved items come BEFORE the confirmed requirements. Each carries its OWN
          ownership-matched remediation — a catalog gap must never be presented as something more
          conversation can fix, so there is no blanket "settle these in conversation" line. */}
      {model.unresolvedItems.length > 0 && (
        <Panel heading="Needs clarification" tone="attention">
          <ul className="fx-plain-list" aria-label="unresolved items">
            {model.unresolvedItems.map((item) => (
              <li key={`${item.code}:${item.message}`} data-ownership={item.ownership}>
                {item.message}
                <p className="fx-note">{item.remediation}</p>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel heading="What Fabricius understood">
        <dl className="fx-kv">
          <dt>Project</dt>
          <dd>
            {model.purpose.label} <span className="fx-tech">({model.purpose.technical})</span>
          </dd>
          <dt>Controller</dt>
          <dd>
            {model.controller.label} <span className="fx-tech">({model.controller.technical})</span>
            {model.controller.requestedPart !== undefined && ` — requested part: ${model.controller.requestedPart}`}
          </dd>
          <dt>Power</dt>
          <dd>
            {model.supply.sourceLabel}, {model.supply.railVolts} V rail
            {model.supply.rails.length > 0 &&
              ` · also: ${model.supply.rails.map((r) => `${r.volts} V${r.name ? ` (${r.name})` : ''}`).join(', ')}`}
          </dd>
        </dl>

        {/* The captured power facts (operator finding: chemistry/count/range/claim were invisible).
            The catalog VERDICT lives in Needs clarification above; this section shows what was
            CAPTURED, with every conversion carrying its standing unverified note. */}
        {model.power !== undefined && (
          <section aria-label="power details">
            <SectionHeading level={3}>Power details</SectionHeading>
            <dl className="fx-kv">
              <dt>Source</dt>
              <dd>
                {[
                  model.power.source.cellCount !== undefined && model.power.source.chemistry !== undefined
                    ? `${model.power.source.cellCount} × ${model.power.source.chemistry} cells`
                    : model.power.source.chemistry,
                  model.power.source.range !== undefined
                    ? `${model.power.source.range.minVolts}–${model.power.source.range.maxVolts} V (${model.power.source.range.basis})`
                    : model.power.source.nominalVolts !== undefined
                      ? `about ${model.power.source.nominalVolts} V (nominal only — no bounded range)`
                      : undefined,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'not described'}
              </dd>
              {model.power.transitions.map((t, i) => (
                <span key={i} style={{ display: 'contents' }}>
                  <dt>Claimed conversion</dt>
                  <dd>
                    {/* The BOUNDED source range, whole — never a midpoint (operator finding). */}
                    {t.fromRange !== undefined
                      ? `${t.fromRange.minVolts}–${t.fromRange.maxVolts} V → `
                      : t.fromVolts !== undefined
                        ? `${t.fromVolts} V → `
                        : ''}
                    {t.toVolts} V via {t.mechanism}
                    {t.part !== undefined && ` (“${t.part}”)`}
                    {t.inputPath !== undefined && ` through ${t.inputPath}`}
                    {' — '}
                    <em>{t.note}</em>
                  </dd>
                </span>
              ))}
              {/* A DIRECT source-to-input claim (operator live review): shown as the connection
                  the person actually asked for — bounded source straight into the named input.
                  Never a "conversion", never a destination rail, never a derived voltage. */}
              {model.power.directInput !== undefined && (
                <span style={{ display: 'contents' }}>
                  <dt>Direct connection</dt>
                  <dd>
                    {`${model.power.directInput.sourceLabel} → ${model.power.directInput.destination} ${model.power.directInput.inputPath}`}
                    {model.power.directInput.converterRefused && ' (no regulator — as requested)'}
                    {' — '}
                    <em>{model.power.directInput.note}</em>
                  </dd>
                </span>
              )}
              {model.power.sourceHardware !== undefined && (
                <span style={{ display: 'contents' }}>
                  <dt>Source hardware</dt>
                  <dd>
                    {model.power.sourceHardware
                      .map((h) => `${h.part} (${h.role.replace('-', ' ')})`)
                      .join(' · ')}
                  </dd>
                </span>
              )}
              {model.power.resolvedHardware !== undefined && (
                <span style={{ display: 'contents' }}>
                  <dt>Resolved power hardware</dt>
                  <dd>
                    {[
                      ...(model.power.resolvedHardware.holder !== undefined
                        ? [
                            `${model.power.resolvedHardware.holder.manufacturer} ${model.power.resolvedHardware.holder.mpn} — battery holder (${model.power.resolvedHardware.holder.cellCount} cells)`,
                          ]
                        : []),
                      ...model.power.resolvedHardware.converters.map(
                        (c) => `${c.manufacturer} ${c.mpn} — voltage regulator`,
                      ),
                    ].join(' · ')}
                  </dd>
                </span>
              )}
              {/* The proven chain, end to end (operator format): only a SATISFIED chain has
                  resolvedHardware, so this line can never dress up an unproven one. */}
              {model.power.resolvedHardware !== undefined &&
                model.power.source.range !== undefined &&
                model.power.resolvedHardware.converters.length > 0 && (
                  <span style={{ display: 'contents' }}>
                    <dt>Power chain</dt>
                    <dd>
                      {[
                        `${model.power.source.range.minVolts}–${model.power.source.range.maxVolts} V source`,
                        ...(model.power.resolvedHardware.holder !== undefined
                          ? [
                              `${model.power.resolvedHardware.holder.manufacturer} ${model.power.resolvedHardware.holder.mpn} holder`,
                            ]
                          : []),
                        ...model.power.resolvedHardware.converters.map(
                          (c) => `${c.manufacturer} ${c.mpn} ${c.inputPath}`,
                        ),
                        `${model.power.resolvedHardware.converters[0].toVolts} V rail`,
                      ].join(' → ')}
                    </dd>
                  </span>
                )}
            </dl>
          </section>
        )}

        <SectionHeading level={3}>Requested functions</SectionHeading>
        {model.functions.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="fx-plain-list" aria-label="requested functions">
            {model.functions.map((f) => (
              <li key={f.tag}>
                {f.label}
                {f.count !== undefined ? ` × ${f.count}` : ' (quantity not attributed)'}{' '}
                <span className="fx-tech">({f.tag})</span>
              </li>
            ))}
          </ul>
        )}

        <SectionHeading level={3}>Constraints</SectionHeading>
        {model.constraints.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="fx-plain-list" aria-label="constraints">
            {model.constraints.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
      </Panel>

      {/* Truthful provenance: verbatim user input ONLY under "Your words"… */}
      <Panel heading="Your words" variant="quiet">
        {model.yourWords.length === 0 ? (
          <EmptyState>No verbatim wording is on record for this design.</EmptyState>
        ) : (
          <ul className="fx-plain-list fx-quote" aria-label="your verbatim messages">
            {model.yourWords.map((w) => (
              <li key={w}>“{w}”</li>
            ))}
          </ul>
        )}
      </Panel>

      {/* …and synthesized/normalized notes under "Design notes" — never mixed. */}
      <Panel heading="Design notes" variant="quiet">
        {model.designNotes === undefined ? (
          <EmptyState>The extraction produced no design notes.</EmptyState>
        ) : (
          <p>{model.designNotes}</p>
        )}
      </Panel>

      <Panel heading="Confirm and generate" variant="quiet">
        <p>
          <Button onClick={onGenerate} variant="primary" disabled={busy || blocked}>
            Confirm and generate
          </Button>{' '}
          <Button onClick={onNotMyProject} disabled={busy}>
            {NOT_MY_PROJECT_ACTION}
          </Button>{' '}
          <Button onClick={onBack} variant="quiet" disabled={busy}>
            Back to conversation
          </Button>
        </p>
        {blocked && (
          <p className="fx-callout" data-tone="blocked" role="status">
            {blockReason}
          </p>
        )}
      </Panel>

      {error !== undefined && <p role="alert">{error}</p>}
    </section>
  );
}
