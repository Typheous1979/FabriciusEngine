// Requirements Review screen (Phase 1 UX Foundation) — every field of the canonical review model made
// visible BEFORE generation: purpose, controller, supply+rails, requested functions with attributed
// quantities, constraints, the unresolved-information callout, and the user's original wording exactly
// where the schema/session carries it. Consumes the presentation model only — no domain re-derivation.

import type { RequirementsReviewModel } from '../../presentation/presentation-model';
import { Button } from '../primitives/button';
import { Panel } from '../primitives/panel';
import { SectionHeading } from '../primitives/section-heading';
import { EmptyState } from '../primitives/empty-state';

export interface RequirementsReviewScreenProps {
  model: RequirementsReviewModel;
  busy: boolean;
  error?: string;
  headingRef?: (el: HTMLHeadingElement | null) => void;
  onBack(): void;
  onGenerate(): void;
}

export function RequirementsReviewScreen({
  model,
  busy,
  error,
  headingRef,
  onBack,
  onGenerate,
}: RequirementsReviewScreenProps) {
  return (
    <section aria-label="Requirements review">
      <SectionHeading level={2} focusable headingRef={headingRef}>
        Requirements review
      </SectionHeading>

      <Panel heading="Project">
        <dl className="fx-kv">
          <dt>Purpose</dt>
          <dd>{model.purpose}</dd>
          <dt>Controller</dt>
          <dd>
            {model.controller.family}
            {model.controller.requestedPart !== undefined && ` — requested part: ${model.controller.requestedPart}`}
          </dd>
          <dt>Supply</dt>
          <dd>
            {model.supply.railVolts} V rail · source: {model.supply.source}
          </dd>
          {model.supply.rails.length > 0 && (
            <>
              <dt>Declared rails</dt>
              <dd>{model.supply.rails.map((r) => `${r.volts} V${r.name ? ` (${r.name})` : ''}`).join(', ')}</dd>
            </>
          )}
        </dl>
      </Panel>

      <Panel heading="Requested functions">
        {model.functions.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="fx-plain-list" aria-label="requested functions">
            {model.functions.map((f) => (
              <li key={f.tag}>
                {f.tag}
                {f.count !== undefined ? ` × ${f.count}` : ' (quantity not attributed)'}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel heading="Constraints">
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

      <Panel heading="Unresolved information">
        {model.unresolved.length === 0 ? (
          <EmptyState>Nothing unresolved — supply and controller are pinned.</EmptyState>
        ) : (
          <div className="fx-callout">
            <ul className="fx-plain-list" aria-label="unresolved items">
              {model.unresolved.map((u) => (
                <li key={u}>{u}</li>
              ))}
            </ul>
            <p className="fx-note">You can go back and settle these before generating, or generate anyway.</p>
          </div>
        )}
      </Panel>

      <Panel heading="Your original wording">
        {model.userWording.notes === undefined && model.userWording.unrepresentable.length === 0 ? (
          <EmptyState>The schema carries no free-text wording for this design.</EmptyState>
        ) : (
          <>
            {model.userWording.notes !== undefined && <p>{model.userWording.notes}</p>}
            {model.userWording.unrepresentable.length > 0 && (
              <ul className="fx-plain-list" aria-label="values the extraction could not represent">
                {model.userWording.unrepresentable.map((v) => (
                  <li key={v}>{v}</li>
                ))}
              </ul>
            )}
          </>
        )}
      </Panel>

      <p>
        <Button onClick={onBack} variant="quiet" disabled={busy}>
          Back to conversation
        </Button>{' '}
        <Button onClick={onGenerate} variant="primary" disabled={busy}>
          Generate design
        </Button>
      </p>
      {error !== undefined && <p role="alert">{error}</p>}
    </section>
  );
}
