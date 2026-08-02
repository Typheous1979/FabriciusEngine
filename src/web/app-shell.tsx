// App shell (Phase 1 UX repair; evolved by the local runtime bridge): skip link, banner, progress
// stepper, main landmark, and the async orchestration over the injected WebAppDependencies boundary —
// screens stay presentational and runtime-replaceable. The shell renders the runtime's TRUTH: the
// capability metadata drives the offline-demo banner OR the local-live banner (with the model and the
// key state), the guided choices, and the free-form rejection text; the interpretation state and the
// review model's blocking gaps drive the generation block (reason rendered beside the action).
//
// FAILURE HANDLING is honest by construction. Every runtime rejection is a RuntimeFailure carrying a
// code from the closed vocabulary; the shell renders novice copy for that code plus the authored
// detail, keeps the transcript and every prior artifact, and never advances the screen. A failed
// extraction or generation therefore CANNOT be mistaken for a success — the reducer has no path from
// 'failed' to 'review' or 'result'.
//
// Keyboard focus moves to each screen's heading on a state transition. Consumes the canonical
// presentation models; derives nothing itself.

import { useEffect, useReducer, useRef } from 'react';
import type { WebAppDependencies } from './app-dependencies';
import { appReducer, continuationOf, initialAppState, type Screen } from './app-state';
import { asRuntimeFailure } from './runtime-failure';
import {
  OFFLINE_DEMO_BANNER_PREFIX,
  OFFLINE_DEMO_EXPLANATION,
  offlineDemoRejection,
  LIVE_BANNER_PREFIX,
  LIVE_EXPLANATION,
  LIVE_NO_KEY_NOTICE,
  FAILURE_TRANSCRIPT_PRESERVED,
  failureHeadline,
  BLOCK_REASON_CONTRADICTED,
  BLOCK_REASON_UNRESOLVED_PREFIX,
  BLOCK_REASON_RUNTIME_FAILURE_PREFIX,
} from './ui-copy';
import { ConversationScreen, type RuntimeBanner } from './screens/conversation-screen';
import { RequirementsReviewScreen } from './screens/requirements-review-screen';
import { DesignResultScreen } from './screens/design-result-screen';

export interface AppShellProps {
  deps: WebAppDependencies;
}

const STEPS: { screen: Screen; label: string }[] = [
  { screen: 'conversation', label: 'Conversation' },
  { screen: 'review', label: 'Requirements review' },
  { screen: 'result', label: 'Design result' },
];

export function AppShell({ deps }: AppShellProps) {
  const [state, dispatch] = useReducer(appReducer, initialAppState);
  const headingEl = useRef<HTMLHeadingElement | null>(null);
  const lastScreen = useRef<Screen>(state.screen);

  // Managed focus: when the screen changes, move keyboard focus to the new screen's heading.
  useEffect(() => {
    if (lastScreen.current !== state.screen) {
      lastScreen.current = state.screen;
      headingEl.current?.focus();
    }
  }, [state.screen]);
  const headingRef = (el: HTMLHeadingElement | null) => {
    headingEl.current = el;
  };

  const caps = deps.capabilities;
  const live = caps.mode === 'local-live';
  const scenario = caps.scenarioName ?? 'demonstration';

  const runtimeBanner: RuntimeBanner = live
    ? {
        title: `${LIVE_BANNER_PREFIX}${caps.model ?? 'unknown'}`,
        description: caps.keyConfigured === false ? LIVE_NO_KEY_NOTICE : '',
        explanation: LIVE_EXPLANATION,
        tone: caps.keyConfigured === false ? 'attention' : 'info',
      }
    : {
        title: `${OFFLINE_DEMO_BANNER_PREFIX}${scenario}`,
        description: caps.scenarioDescription ?? '',
        explanation: OFFLINE_DEMO_EXPLANATION,
        tone: 'info',
      };

  const failed = (err: unknown) => {
    const failure = asRuntimeFailure(err, 'server-unavailable', failureHeadline('server-unavailable'));
    dispatch({
      type: 'failed',
      error: { code: failure.code, message: failure.message },
      state: failure.state,
    });
  };

  async function send(content: string) {
    dispatch({ type: 'user-said', content });
    dispatch({ type: 'busy', value: true });
    const carried = continuationOf({ ...state, turns: [...state.turns, { role: 'user', content }] });
    try {
      const { state: next } = await deps.nextAssistantReply(carried);
      dispatch({ type: 'continued', state: next });
    } catch (e) {
      failed(e);
    }
  }

  async function review() {
    dispatch({ type: 'busy', value: true });
    try {
      const result = await deps.extractRequirements(continuationOf(state));
      dispatch({
        type: 'reviewed',
        requirements: result.requirements,
        review: result.review,
        state: result.state,
      });
    } catch (e) {
      failed(e);
    }
  }

  async function generate() {
    if (state.requirements === undefined) {
      return;
    }
    dispatch({ type: 'busy', value: true });
    try {
      const design = await deps.generate(state.requirements, continuationOf(state));
      dispatch({ type: 'generated', design });
    } catch (e) {
      failed(e);
    }
  }

  // The generation block reason (rendered beside the action, never a tooltip). A keyless local-live
  // runtime blocks too: the operator is told what is missing rather than shown a dead button.
  const reviewModel = state.review;
  const blockReason =
    state.interpretation === 'contradicted'
      ? BLOCK_REASON_CONTRADICTED
      : reviewModel !== undefined && reviewModel.blocking
        ? `${BLOCK_REASON_UNRESOLVED_PREFIX}${reviewModel.unresolved.join('; ')}.`
        : live && caps.keyConfigured === false
          ? `${BLOCK_REASON_RUNTIME_FAILURE_PREFIX}${LIVE_NO_KEY_NOTICE}`
          : state.error !== undefined
            ? `${BLOCK_REASON_RUNTIME_FAILURE_PREFIX}${failureHeadline(state.error.code)} ${state.error.message}`
            : undefined;

  // The honest failure line every screen shows: what failed, in novice words, plus the standing promise
  // that nothing was discarded. Never phrased as a partial success.
  const failureText =
    state.error === undefined
      ? undefined
      : `${failureHeadline(state.error.code)} ${state.error.message} ${FAILURE_TRANSCRIPT_PRESERVED}`;

  return (
    <div className="fx-shell">
      <a className="fx-skip-link" href="#main">
        Skip to main content
      </a>
      <header className="fx-header">
        <h1>Fabricius Engine</h1>
        <nav className="fx-stepper" aria-label="progress">
          <ol>
            {STEPS.map((s) => (
              <li key={s.screen} aria-current={state.screen === s.screen ? 'step' : undefined}>
                {s.label}
              </li>
            ))}
          </ol>
        </nav>
      </header>

      <main id="main">
        {state.screen === 'conversation' && (
          <ConversationScreen
            turns={state.turns}
            busy={state.busy}
            error={failureText}
            runtimeBanner={runtimeBanner}
            guidedReplies={caps.guidedReplies?.(state.turns) ?? []}
            freeFormSupported={caps.supportsFreeForm}
            rejectionText={offlineDemoRejection(scenario)}
            interpretationContradicted={state.interpretation === 'contradicted'}
            headingRef={headingRef}
            onSend={(content) => void send(content)}
            onReview={() => void review()}
          />
        )}
        {state.screen === 'review' && reviewModel !== undefined && (
          <RequirementsReviewScreen
            model={reviewModel}
            busy={state.busy}
            error={failureText}
            blockReason={blockReason}
            headingRef={headingRef}
            onBack={() => dispatch({ type: 'back-to-conversation' })}
            onNotMyProject={() => dispatch({ type: 'not-my-project' })}
            onGenerate={() => void generate()}
          />
        )}
        {state.screen === 'result' && state.design !== undefined && (
          <DesignResultScreen
            model={state.design}
            headingRef={headingRef}
            onBackToReview={() => dispatch({ type: 'back-to-review' })}
          />
        )}
      </main>
    </div>
  );
}
