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

      {/* BLOCKING unresolved items come BEFORE the confirmed requirements. */}
      {model.unresolved.length > 0 && (
        <Panel heading="Needs clarification" tone="attention">
          <ul className="fx-plain-list" aria-label="unresolved items">
            {model.unresolved.map((u) => (
              <li key={u}>{u}</li>
            ))}
          </ul>
          <p className="fx-note">Settle these in the conversation before generating a design.</p>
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
