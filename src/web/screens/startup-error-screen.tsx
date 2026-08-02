// The local-live STARTUP failure surface. When the browser cannot reach the local API server (or the
// server answers something the contract rejects) the operator gets this screen — never the offline
// demonstration wearing a live label, and never a blank page.
//
// It states three things plainly: what failed, that nothing about their project has been interpreted,
// and exactly how to start the server. Presentational only: retry is the composition root's business.

import { Button } from '../primitives/button';
import { SectionHeading } from '../primitives/section-heading';
import {
  LIVE_STARTUP_HEADING,
  LIVE_SERVER_UNAVAILABLE_NOTICE,
  RETRY_ACTION,
  failureHeadline,
} from '../ui-copy';

export interface StartupErrorScreenProps {
  code: string;
  detail: string;
  onRetry(): void;
}

export function StartupErrorScreen({ code, detail, onRetry }: StartupErrorScreenProps) {
  return (
    <section aria-label="Local live engine unavailable">
      <SectionHeading level={2} focusable>
        {LIVE_STARTUP_HEADING}
      </SectionHeading>
      <p className="fx-callout" data-tone="attention" role="alert">
        {failureHeadline(code)} {detail}
      </p>
      <p className="fx-note">{LIVE_SERVER_UNAVAILABLE_NOTICE}</p>
      <p>
        <Button variant="primary" onClick={onRetry}>
          {RETRY_ACTION}
        </Button>
      </p>
    </section>
  );
}
