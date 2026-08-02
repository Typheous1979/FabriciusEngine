// App shell (Phase 1 UX repair): skip link, banner, progress stepper, main landmark, and the async
// orchestration over the injected WebAppDependencies boundary — screens stay presentational and
// runtime-replaceable. The shell renders the runtime's TRUTH: the capability metadata drives the
// offline-demo banner, the guided choices, and the free-form rejection text; the interpretation state
// and the review model's blocking gaps drive the generation block (reason rendered beside the action).
// Keyboard focus moves to each screen's heading on a state transition. Consumes the canonical
// presentation models; derives nothing itself.

import { useEffect, useReducer, useRef } from 'react';
import type { WebAppDependencies } from './app-dependencies';
import { appReducer, initialAppState, type Screen } from './app-state';
import { requirementsReviewModel, designPresentationModel } from '../presentation/presentation-model';
import type { Transcript } from '../modules/conversation/conversation-module';
import {
  OFFLINE_DEMO_BANNER_PREFIX,
  OFFLINE_DEMO_EXPLANATION,
  offlineDemoRejection,
  BLOCK_REASON_CONTRADICTED,
  BLOCK_REASON_UNRESOLVED_PREFIX,
  BLOCK_REASON_RUNTIME_FAILURE_PREFIX,
} from './ui-copy';
import { ConversationScreen, type DemoBanner } from './screens/conversation-screen';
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

  const transcript = (): Transcript => ({ turns: state.turns });
  const caps = deps.capabilities;
  const scenario = caps.scenarioName ?? 'demonstration';

  const demoBanner: DemoBanner | undefined =
    caps.mode === 'offline-demo'
      ? {
          title: `${OFFLINE_DEMO_BANNER_PREFIX}${scenario}`,
          description: caps.scenarioDescription ?? '',
          explanation: OFFLINE_DEMO_EXPLANATION,
        }
      : undefined;

  async function send(content: string) {
    dispatch({ type: 'user-said', content });
    dispatch({ type: 'busy', value: true });
    try {
      const reply = await deps.nextAssistantReply({ turns: [...state.turns, { role: 'user', content }] });
      dispatch({ type: 'assistant-said', content: reply });
      dispatch({ type: 'busy', value: false });
    } catch (e) {
      dispatch({ type: 'failed', message: e instanceof Error ? e.message : 'The assistant could not reply.' });
    }
  }

  async function review() {
    dispatch({ type: 'busy', value: true });
    try {
      const requirements = await deps.extractRequirements(transcript());
      dispatch({ type: 'reviewed', requirements });
    } catch (e) {
      dispatch({ type: 'failed', message: e instanceof Error ? e.message : 'Extraction failed.' });
    }
  }

  async function generate() {
    if (state.requirements === undefined) {
      return;
    }
    dispatch({ type: 'busy', value: true });
    try {
      const result = await deps.generate(state.requirements);
      dispatch({ type: 'generated', result });
    } catch (e) {
      dispatch({ type: 'failed', message: e instanceof Error ? e.message : 'Generation failed.' });
    }
  }

  // The review model + the generation block reason (rendered beside the action, never a tooltip).
  const reviewModel =
    state.requirements !== undefined
      ? requirementsReviewModel(state.requirements, {
          yourWords: state.turns.filter((t) => t.role === 'user').map((t) => t.content),
        })
      : undefined;
  const blockReason =
    state.interpretation === 'contradicted'
      ? BLOCK_REASON_CONTRADICTED
      : reviewModel !== undefined && reviewModel.blocking
        ? `${BLOCK_REASON_UNRESOLVED_PREFIX}${reviewModel.unresolved.join('; ')}.`
        : state.error !== undefined
          ? `${BLOCK_REASON_RUNTIME_FAILURE_PREFIX}${state.error}`
          : undefined;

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
            error={state.error}
            demoBanner={demoBanner}
            guidedReplies={caps.guidedReplies?.(transcript()) ?? []}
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
            error={state.error}
            blockReason={blockReason}
            headingRef={headingRef}
            onBack={() => dispatch({ type: 'back-to-conversation' })}
            onNotMyProject={() => dispatch({ type: 'not-my-project' })}
            onGenerate={() => void generate()}
          />
        )}
        {state.screen === 'result' && state.result !== undefined && (
          <DesignResultScreen
            model={designPresentationModel(state.result)}
            headingRef={headingRef}
            onBackToReview={() => dispatch({ type: 'back-to-review' })}
          />
        )}
      </main>
    </div>
  );
}
