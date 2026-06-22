// @vitest-environment happy-dom
import { afterEach, describe, it, expect } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { ChatApp } from '../src/web/chat-app';
import { LlmConversationModule } from '../src/modules/conversation/conversation-module';
import { MockLlmClient } from '../src/shared/llm/mock-llm-client';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import type { Requirements } from '../src/shared/models';

// M1 "one UI -> artifact e2e test": drive the React chat pane and confirm it renders artifacts
// produced through the full conversation -> recommender seam. All deps are injected and offline:
// the conversation is backed by a MockLlmClient (frozen extraction, ADR-0005) and the catalog by
// fixtures (ADR-0006). No live LLM, no network, no real browser — happy-dom + Testing Library.

afterEach(cleanup);

describe('ChatApp UI -> artifact (M1 end-to-end)', () => {
  it('renders a BOM + wiring of real catalog parts from a brief', async () => {
    const structured: Partial<Requirements> = {
      projectType: 'sensor-logger',
      mcu: { family: 'esp32' },
      supply: { railVolts: 3.3, source: 'usb' },
      functions: ['temperature', 'display-led'],
    };
    const conversation = new LlmConversationModule(new MockLlmClient({ structured }));
    const recommender = new TrivialRecommender();
    const provider = new FixtureComponentSearchProvider();

    render(<ChatApp conversation={conversation} recommender={recommender} provider={provider} />);

    // Nothing rendered until the user acts.
    expect(screen.queryByRole('region', { name: 'artifacts' })).toBeNull();

    fireEvent.change(screen.getByLabelText('design brief'), {
      target: { value: 'ESP32 temperature logger with a status LED, USB powered.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /generate artifacts/i }));

    // After the async seam resolves, the BOM table shows the real, catalog-resolved parts. Temperature
    // resolves via the controlled vocabulary to the temperature-sensor DS18B20 (exact-fit), not the old
    // free-text-first DHT22.
    expect(await screen.findByText('ESP32-WROOM-32')).toBeTruthy();
    expect(screen.getByText('DS18B20')).toBeTruthy();
    expect(screen.getByText('CF14JT220R')).toBeTruthy();

    // The wiring suggestion rendered with at least one net.
    expect(screen.getByRole('heading', { name: 'Wiring suggestion' })).toBeTruthy();
    const nets = screen.getByRole('list', { name: 'nets' });
    expect(within(nets).getAllByRole('listitem').length).toBeGreaterThan(0);
  });
});
