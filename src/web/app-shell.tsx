// App shell (Phase 1 UX Foundation): skip link, banner, progress stepper, main landmark, and the async
// orchestration over the injected WebAppDependencies boundary — screens stay presentational and
// runtime-replaceable. Keyboard focus moves to each screen's heading on a state transition (visible,
// managed focus). Consumes the canonical presentation models; derives nothing itself.

import { useEffect, useReducer, useRef } from 'react';
import type { WebAppDependencies } from './app-dependencies';
import { appReducer, initialAppState, type Screen } from './app-state';
import { requirementsReviewModel, designPresentationModel } from '../presentation/presentation-model';
import type { Transcript } from '../modules/conversation/conversation-module';
import { ConversationScreen } from './screens/conversation-screen';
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
            headingRef={headingRef}
            onSend={(content) => void send(content)}
            onReview={() => void review()}
          />
        )}
        {state.screen === 'review' && state.requirements !== undefined && (
          <RequirementsReviewScreen
            model={requirementsReviewModel(state.requirements)}
            busy={state.busy}
            error={state.error}
            headingRef={headingRef}
            onBack={() => dispatch({ type: 'back-to-conversation' })}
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
