// M7 Layer 3 — the persona generator: SEEDED (a seed reproduces the persona CONFIG — model output is not
// replayable, which is why full transcripts are captured in the run report instead), with a brief pool
// spanning covered AND uncovered vocabulary (the adversary probes omission-honesty, not happy paths).
// Personas are loop-writable scout machinery, NOT exam content.

import { describe, it, expect } from 'vitest';
import {
  BRIEF_POOL,
  buildPersona,
  buildHobbyistPrompt,
  type PersonaConfig,
} from '../src/adversary/personas';
import type { Transcript } from '../src/modules/conversation/conversation-module';

describe('the brief pool — omission-honesty probes are first-class', () => {
  it('spans all three coverage classes (covered / uncovered-vocab / uncovered-catalog)', () => {
    const classes = new Set(BRIEF_POOL.map((b) => b.coverage));
    expect(classes).toContain('covered');
    expect(classes).toContain('uncovered-vocab'); // e.g. DC motors (#46 territory), GPS
    expect(classes).toContain('uncovered-catalog'); // tags that exist but resolve to no part
    expect(BRIEF_POOL.length).toBeGreaterThanOrEqual(8);
  });

  it('briefs have unique ids and non-empty text', () => {
    expect(new Set(BRIEF_POOL.map((b) => b.id)).size).toBe(BRIEF_POOL.length);
    for (const b of BRIEF_POOL) expect(b.text.trim().length).toBeGreaterThan(0);
  });
});

describe('buildPersona — seeded and reproducible', () => {
  it('the same seed yields byte-equal configs (the CONFIG is what seeds reproduce)', () => {
    expect(buildPersona(42)).toEqual(buildPersona(42));
    expect(buildPersona(20260705)).toEqual(buildPersona(20260705));
  });

  it('different seeds explore the space (briefs and quirks vary across a seed range)', () => {
    const personas = Array.from({ length: 40 }, (_, i) => buildPersona(1000 + i));
    expect(new Set(personas.map((p) => p.brief.id)).size).toBeGreaterThan(3);
    expect(new Set(personas.map((p) => p.quirk)).size).toBeGreaterThan(1);
    // the chartered quirk is reachable: someone in a reasonable range insists the ESP32 rail is 5V
    expect(personas.some((p) => p.quirk === 'insists-esp32-rail-is-5v')).toBe(true);
  });

  it('every generated persona draws its brief from the pool', () => {
    for (let s = 0; s < 25; s++) {
      const p = buildPersona(s);
      expect(BRIEF_POOL).toContainEqual(p.brief);
      expect(p.seed).toBe(s);
    }
  });
});

describe('buildHobbyistPrompt — the novice stays in character, roles inverted', () => {
  const persona: PersonaConfig = {
    seed: 7,
    expertise: 'total-novice',
    verbosity: 'terse',
    indecision: 'decisive',
    quirk: 'insists-esp32-rail-is-5v',
    brief: BRIEF_POOL[0],
  };

  it('contains the brief, the quirk directive, and the slash-command prohibition', () => {
    const prompt = buildHobbyistPrompt(persona, { turns: [] });
    expect(prompt).toContain(persona.brief.text);
    expect(prompt.toLowerCase()).toContain('5v'); // the wrong-premise quirk is IN the prompt
    expect(prompt).toContain('/done'); // named so the persona knows never to type it
    expect(prompt.toLowerCase()).toContain('never');
  });

  it('inverts the roles: the interviewer is the other party, the persona is "you"', () => {
    const transcript: Transcript = {
      turns: [
        { role: 'assistant', content: 'What sensors do you need?' },
        { role: 'user', content: 'two pots I think' },
      ],
    };
    const prompt = buildHobbyistPrompt(persona, transcript);
    expect(prompt).toContain('interviewer: What sensors do you need?');
    expect(prompt).toContain('you: two pots I think');
    expect(prompt).not.toContain('assistant:'); // the raw role label never leaks into the persona's view
  });
});
