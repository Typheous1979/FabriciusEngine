// Interactive CLI — the design interview (Inc 3). Run with: npm run cli  (vite-node src/cli/interview.ts).
// This is the first surface a human can actually converse with: it interviews you about your project,
// extracts a Requirements object, recommends parts, and prints a real BOM + wiring (honesty-framed).
//
// NOT a test and NOT wired into CI: it is outside the vitest glob (tests/**), so it never runs in CI; the
// AnthropicLlmClient (which needs a real key) is constructed only here in main() at runtime, so typecheck
// and lint touch this file but never execute it — CI stays hermetic. It reuses the same three deps ChatApp
// takes (conversation, recommender, provider) plus the new Interviewer, and the shared renderArtifactText.
//
// Key handling: AnthropicLlmClient reads ANTHROPIC_API_KEY from the env (throws if absent). We print the
// MODEL in use, never the key. Default Haiku 4.5; ANTHROPIC_MODEL=claude-opus-4-8 flips it with no change.

import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

import { AnthropicLlmClient } from '../shared/llm/anthropic-llm-client';
import { LlmConversationModule, type Transcript } from '../modules/conversation/conversation-module';
import { ConversationStateMachine } from '../modules/conversation/conversation-state-machine';
import { resolveCompletionAction } from '../modules/conversation/completion-judgment';
import { Interviewer } from '../modules/conversation/interviewer';
import { TrivialRecommender } from '../modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../modules/search/fixture-provider';
import { renderArtifactText } from '../presentation/render-text';

async function main(): Promise<void> {
  const client = new AnthropicLlmClient(); // reads ANTHROPIC_API_KEY + ANTHROPIC_MODEL; throws if no key
  console.log(`Fabricius Engine — design interview (model: ${client.model})`);
  console.log('Answer the questions in plain language. Type "/done" to generate now, or "/quit" to exit.\n');

  const conversation = new LlmConversationModule(client);
  const interviewer = new Interviewer(client); // shares the one client (one key read, one SDK instance)
  const recommender = new TrivialRecommender();
  const provider = new FixtureComponentSearchProvider();
  const stateMachine = new ConversationStateMachine(client); // #39: the same shared client powers judgeCompletion
  const rl = createInterface({ input, output });
  const transcript: Transcript = { turns: [] };

  // Opening assistant turn (empty transcript => the prompt produces the greeting + first question).
  const opening = await interviewer.nextTurn(transcript);
  transcript.turns.push({ role: 'assistant', content: opening });
  console.log(`assistant: ${opening}\n`);

  // #39: one prompt-back per interview — when the user signals done but the conversation isn't sufficient,
  // the interviewer asks about the biggest gap ONCE; a repeated done signal after that is respected.
  let promptedBack = false;

  for (;;) {
    const line = (await rl.question('you: ')).trim();
    if (line === '/quit') {
      rl.close();
      return;
    }
    if (line === '') {
      continue; // re-prompt on an empty line
    }
    if (line === '/done') {
      break; // explicit completion override (not added to the transcript; never reaches the state machine)
    }
    transcript.turns.push({ role: 'user', content: line });
    // #39: the per-turn completion + sufficiency judgment. Exact "generate it" completes deterministically
    // inside judgeCompletion (no LLM call); a judgment failure returns not-done (the interview continues —
    // never falsely completed, never stranded: /done and "generate it" stay live).
    const judgment = await stateMachine.judgeCompletion(transcript);
    const action = resolveCompletionAction(judgment, promptedBack);
    if (action === 'terminate') {
      break;
    }
    if (action === 'prompt-back') {
      promptedBack = true;
    }
    const reply = await interviewer.nextTurn(
      transcript,
      action === 'prompt-back' ? judgment.missing : undefined,
    );
    transcript.turns.push({ role: 'assistant', content: reply });
    console.log(`\nassistant: ${reply}\n`);
  }

  // Diagnostic: print the EXTRACTED Requirements before rendering, so extraction faults stay distinct
  // from pipeline faults — and any io the model still confabulated is visible here, attributable to
  // extraction (not the recommender).
  try {
    console.log('\n── Extracted Requirements ──');
    const requirements = await conversation.extract(transcript);
    console.log(JSON.stringify(requirements, null, 2));

    console.log('\n── Suggested design ──');
    const result = await recommender.recommend(requirements, provider);
    console.log(renderArtifactText(result));
  } catch (err) {
    console.error('\nExtraction/recommendation failed:', err instanceof Error ? err.message : err);
  } finally {
    rl.close();
  }
}

void main();
