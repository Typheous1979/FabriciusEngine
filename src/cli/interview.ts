// Interactive CLI — the design interview (Inc 3). Run with: npm run cli  (vite-node src/cli/interview.ts).
// This is the first surface a human can actually converse with: it interviews you about your project,
// extracts a Requirements object, recommends parts, and prints a real BOM + wiring (honesty-framed).
//
// NOT a test and NOT wired into CI: it is outside the vitest glob (tests/**), so it never runs in CI; the
// AnthropicLlmClient (which needs a real key) is constructed only here in main() at runtime, so typecheck
// and lint touch this file but never execute it — CI stays hermetic. This file is now WIRING ONLY: the
// session loop + the recoverable generation step live in interview-session.ts (#47), where they are
// deterministically testable — a failed generation surfaces a plain-language message and the interview
// continues with the transcript intact; only /quit or a successful generation ends the session.
//
// Key handling: AnthropicLlmClient reads ANTHROPIC_API_KEY from the env (throws if absent). We print the
// MODEL in use, never the key. Default Haiku 4.5; ANTHROPIC_MODEL=claude-opus-4-8 flips it with no change.

import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

import { AnthropicLlmClient } from '../shared/llm/anthropic-llm-client';
import { LlmConversationModule } from '../modules/conversation/conversation-module';
import { ConversationStateMachine } from '../modules/conversation/conversation-state-machine';
import { Interviewer } from '../modules/conversation/interviewer';
import { TrivialRecommender } from '../modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../modules/search/fixture-provider';
import { runInterviewSession, generateDesign } from '../application/interview-session';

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
  try {
    await runInterviewSession(
      {
        nextTurn: (transcript, missing, extractionFailed) =>
          interviewer.nextTurn(transcript, missing, extractionFailed),
        judge: (transcript) => stateMachine.judgeCompletion(transcript),
        generate: (transcript, print, priorInvalidTags) =>
          generateDesign({ conversation, recommender, provider }, transcript, print, priorInvalidTags),
      },
      {
        ask: () => rl.question('you: '),
        say: (line) => console.log(line),
      },
    );
  } finally {
    rl.close();
  }
}

void main();
