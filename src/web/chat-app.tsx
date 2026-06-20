// ChatApp — the minimal chat pane that drives the conversation->recommender seam end to end and
// renders the resulting artifacts. Dependencies are INJECTED (conversation, recommender, provider)
// so the UI stays deterministic and network-free in tests (ADR-0005/0006): in tests the conversation
// module is backed by a MockLlmClient and the provider by fixtures. No live LLM, no live catalog.
//
// Scope fence (SPEC §4): this is a chat pane + rendered artifact, not a designed UI.

import { useState } from 'react';
import type { ConversationModule, Transcript } from '../modules/conversation/conversation-module';
import type { Recommender, RecommendationResult } from '../modules/recommend/recommender';
import type { ComponentSearchProvider } from '../modules/search/component-search-provider';
import { ArtifactView } from './artifact-view';

export interface ChatAppDeps {
  conversation: ConversationModule;
  recommender: Recommender;
  provider: ComponentSearchProvider;
}

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

export function ChatApp({ conversation, recommender, provider }: ChatAppDeps) {
  const [brief, setBrief] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [result, setResult] = useState<RecommendationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    const text = brief.trim();
    if (text === '' || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    setMessages((m) => [...m, { role: 'user', content: text }]);
    try {
      const transcript: Transcript = { turns: [{ role: 'user', content: text }] };
      const requirements = await conversation.extract(transcript);
      const res = await recommender.recommend(requirements, provider);
      setResult(res);
      setMessages((m) => [
        ...m,
        { role: 'assistant', content: `Suggested ${res.bom.lines.length} part(s). See the artifacts below.` },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to generate artifacts.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <h1>Fabricius Engine</h1>

      <ol aria-label="conversation">
        {messages.map((m, i) => (
          <li key={i}>
            <strong>{m.role}:</strong> {m.content}
          </li>
        ))}
      </ol>

      <textarea
        aria-label="design brief"
        value={brief}
        onChange={(e) => setBrief(e.target.value)}
        placeholder="Describe your project, e.g. an ESP32 temperature logger with a status LED."
      />
      <button type="button" onClick={() => void generate()} disabled={busy}>
        Generate artifacts
      </button>

      {error !== null && <p role="alert">{error}</p>}
      {result !== null && <ArtifactView result={result} />}
    </main>
  );
}
