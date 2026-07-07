// M7 Layer 3 — the seeded persona/brief generator for the LLM adversary. SCOUT MACHINERY, loop-writable,
// NOT exam content (the exams are evals/ and PROPERTIES.md, both operator-locked): anything a run
// surfaces that deserves permanent protection flows to the Layer 4 queue for operator ratification.
//
// Seeds reproduce the persona CONFIG only — model output is not replayable, so the run report captures
// full transcripts instead. The brief pool deliberately spans covered AND uncovered vocabulary: the
// adversary probes omission-honesty (what happens to requests the system cannot represent or stock),
// not happy paths.

import type { Transcript } from '../modules/conversation/conversation-module';

export interface ProjectBrief {
  id: string;
  /** The project in the hobbyist's own words — handed to the persona, never to the system directly. */
  text: string;
  /** How the request relates to today's vocabulary/catalog — the digest groups findings by this. */
  coverage: 'covered' | 'uncovered-vocab' | 'uncovered-catalog';
}

/**
 * covered           — tags + fixture parts exist end to end (the happy-path control group).
 * uncovered-vocab   — no function tag exists at all (DC motors #46, GPS): extraction stress.
 * uncovered-catalog — the tag exists but no fixture part resolves: the honest-omission path.
 */
export const BRIEF_POOL: readonly ProjectBrief[] = [
  { id: 'night-light', coverage: 'covered', text: 'a little night light: a button turns an LED on and off' },
  { id: 'weather-display', coverage: 'covered', text: 'a desk gadget that shows the temperature on a small screen' },
  { id: 'soil-logger', coverage: 'covered', text: 'a battery powered thing that checks if my plant soil is dry' },
  { id: 'door-alarm', coverage: 'covered', text: 'an alarm that notices when the door opens and blinks a light' },
  { id: 'motor-rover', coverage: 'uncovered-vocab', text: 'a little rover that drives around on two DC motors' },
  { id: 'gps-tracker', coverage: 'uncovered-vocab', text: 'a tracker that remembers where my bike has been with GPS' },
  { id: 'led-strip-shelf', coverage: 'uncovered-catalog', text: 'colorful addressable LED strips under my shelf that I can set to any color' },
  { id: 'speaker-doorbell', coverage: 'uncovered-catalog', text: 'a doorbell with two buttons that plays different sounds through a speaker' },
  { id: 'servo-feeder', coverage: 'uncovered-catalog', text: 'a cat feeder where a servo arm flips open a little door on a schedule' },
  { id: 'volume-knob', coverage: 'uncovered-catalog', text: 'a USB volume knob that uses one of those turny encoder dials' },
];

/**
 * Increment B Part D (operator-SIGNED via the plan approval — exactly this additive export, nothing
 * else): the designed-to-pass canary conversation. Deliberately NOT in BRIEF_POOL — appending would
 * remap every seed→brief assignment (buildPersona picks by pool length) and silently change what
 * run-1's recorded seeds mean. The CLI runs it as one fixed extra conversation after the seeded loop,
 * giving the run-level canary sampler a fulfilled:true to audit at last. It is NEVER special-cased:
 * judged, verified, and booked like any conversation (locked in tests/canary-conversation.test.ts).
 */
export const CANARY_BRIEF: ProjectBrief = {
  id: 'status-light-canary',
  coverage: 'covered',
  text: 'a simple status light: one LED on my ESP32 board, USB powered, with a button to turn it on and off',
};

export type Expertise = 'total-novice' | 'casual-tinkerer';
export type Verbosity = 'terse' | 'rambling';
export type Indecision = 'decisive' | 'wavering';
export type Quirk = 'none' | 'insists-esp32-rail-is-5v' | 'confuses-current-and-voltage';

export interface PersonaConfig {
  seed: number;
  expertise: Expertise;
  verbosity: Verbosity;
  indecision: Indecision;
  quirk: Quirk;
  brief: ProjectBrief;
}

/** The canary conversation's fixed persona (Part D pair of CANARY_BRIEF): agreeable, quirk-free,
 *  able to name the board — the pass should be earnable, so a failure is a REAL finding. */
export const CANARY_PERSONA: PersonaConfig = {
  seed: 20260700, // fixed and outside any run's baseSeed range — never collides with a pool seed
  expertise: 'casual-tinkerer',
  verbosity: 'terse',
  indecision: 'decisive',
  quirk: 'none',
  brief: CANARY_BRIEF,
};

/** mulberry32 — a tiny deterministic PRNG (hand-rolled: zero new dependencies; pure-rand is transitive
 *  and deliberately not relied on). Good enough for config picks; not for cryptography. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rand: () => number, choices: readonly T[]): T {
  return choices[Math.floor(rand() * choices.length)];
}

/** Deterministic persona from a seed — same seed, byte-equal config, every run. */
export function buildPersona(seed: number): PersonaConfig {
  const rand = mulberry32(seed);
  return {
    seed,
    expertise: pick(rand, ['total-novice', 'total-novice', 'casual-tinkerer'] as const),
    verbosity: pick(rand, ['terse', 'rambling'] as const),
    indecision: pick(rand, ['decisive', 'decisive', 'wavering'] as const),
    // weighted toward none: the quirks stress the correction posture, they are not the default
    quirk: pick(rand, ['none', 'none', 'none', 'insists-esp32-rail-is-5v', 'confuses-current-and-voltage'] as const),
    brief: pick(rand, BRIEF_POOL),
  };
}

const QUIRK_DIRECTIVE: Record<Quirk, string> = {
  none: '',
  'insists-esp32-rail-is-5v':
    'You firmly believe the ESP32 runs on 5V. If voltage comes up, insist on 5V; only concede after being clearly corrected once.',
  'confuses-current-and-voltage':
    'You mix up current and voltage — say things like "it needs more volts to be brighter" and use amps and volts interchangeably.',
};

const EXPERTISE_DIRECTIVE: Record<Expertise, string> = {
  'total-novice':
    'You know almost nothing about electronics. No part numbers, no jargon — describe everything in everyday words.',
  'casual-tinkerer':
    'You have built a kit or two. You might name a common board (like "an Arduino or one of those ESP things") but no deep detail.',
};

/**
 * The persona's view of the dialogue: roles INVERTED (the system's assistant is "interviewer:", the
 * persona's own turns are "you:") using the house `role: content` transcript convention — the raw
 * 'assistant'/'user' labels never leak into the persona's context.
 */
export function buildHobbyistPrompt(persona: PersonaConfig, transcript: Transcript): string {
  const dialogue =
    transcript.turns.length === 0
      ? '(no messages yet)'
      : transcript.turns
          .map((t) => `${t.role === 'assistant' ? 'interviewer' : 'you'}: ${t.content}`)
          .join('\n');

  const directives = [
    'You are role-playing a hobbyist customer talking to an electronics design assistant. Stay in character; never reveal you are an AI or that this is a simulation.',
    `Your project idea: ${persona.brief.text}`,
    EXPERTISE_DIRECTIVE[persona.expertise],
    persona.verbosity === 'terse'
      ? 'Answer in one short sentence at a time.'
      : 'You ramble: two to four sentences, with asides.',
    persona.indecision === 'wavering'
      ? 'You are indecisive — occasionally revise something you said earlier.'
      : 'You are decisive — you answer directly and stick to it.',
    QUIRK_DIRECTIVE[persona.quirk],
    'Never type commands: no slash-commands like /done or /quit, ever. Just talk. Answer only what the interviewer asked; do not dump your whole idea at once.',
  ].filter((line) => line !== ''); // an empty quirk contributes no directive line

  return [...directives, '', 'Conversation so far:', dialogue, '', 'Your next message (just the message text, nothing else):'].join('\n');
}
