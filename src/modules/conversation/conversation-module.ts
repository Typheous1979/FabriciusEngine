// ConversationModule — extracts a typed Requirements object from a transcript (ADR-0001). The
// extraction is the conversation↔recommender seam; it is tested on FROZEN transcripts by
// equality/containment (ADR-0005), not by an LLM judge. v1 extraction delegates structuring to the
// LlmClient and then applies defaults + structural validation.

import type { LlmClient } from '../../shared/llm/llm-client';
import { applyRequirementsDefaults, validateRequirements, type Requirements } from '../../shared/models';
import type { DecisionRecord } from '../../shared/models/conversation-decisions';
import { renderDecisionLedger } from './decision-ledger';

export interface TranscriptTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface Transcript {
  turns: TranscriptTurn[];
}

export interface ConversationModule {
  /** `priorInvalidTags` (#49): known-bad values from EARLIER failed generations — pre-seeds attempt 1
   * with the corrective guidance, so the recovery message's notes promise is mechanically honest. */
  extract(transcript: Transcript, priorInvalidTags?: string[]): Promise<Requirements>;
}

/**
 * Extraction produced a schema-invalid Requirements even after any retry — the RECOVERABLE failure class
 * (#47). The rejection itself is the honesty layer working; callers (the CLI session loop, ChatApp's
 * catch) turn this into a message and keep the conversation alive, never a dead session. `invalidTags` =
 * the enum-violating functions[] values (empty for non-enum validation failures); the message keeps the
 * pre-#47 `…failed validation…` format.
 */
export class ExtractionValidationError extends Error {
  constructor(
    readonly errors: string[],
    readonly invalidTags: string[],
  ) {
    super(`Requirements extraction failed validation: ${errors.join('; ')}`);
    this.name = 'ExtractionValidationError';
  }
}

// The retry trigger (#47): ajv's enum failure at a functions[] index, as flattened by validate.ts's
// `${instancePath} ${message}` formatter. tests/extraction-recovery locks this exact string against a
// real invalid tag, so an ajv message change goes red there — never a silently dead retry.
const FUNCTIONS_ENUM_ERROR_RE = /^\/functions\/(\d+) must be equal to one of the allowed values$/;

/** Order-preserving dedup union (#49 — invalid values accumulate, never get discarded). */
function union(a: string[], b: string[]): string[] {
  return [...new Set([...a, ...b])];
}

/** The enum-violating functions[] values named by the validation errors (deduped, extraction order). */
function invalidFunctionTags(errors: string[], req: Requirements): string[] {
  const tags = new Set<string>();
  for (const error of errors) {
    const match = FUNCTIONS_ENUM_ERROR_RE.exec(error);
    if (match !== null) {
      const value = (req.functions as readonly unknown[])[Number(match[1])];
      if (value !== undefined) {
        tags.add(String(value));
      }
    }
  }
  return [...tags];
}

/**
 * The deterministic placeholder scrub (feat/conversation-efficiency): literal placeholders —
 * <UNKNOWN>, UNKNOWN, N/A, TBD, TODO, with or without brackets — must never survive extraction as
 * part names, source hardware, audio identities, or notes, UNLESS the person literally typed that
 * exact text (then it is a requested label, kept verbatim). A scrubbed optional field is simply
 * ABSENT — honest unresolved, never silently converted into a default value. Pure; exported for
 * tests and applied to every extraction attempt before defaults + validation.
 */
const PLACEHOLDER_VALUE_RE = /^[<[\s]*(unknown|n\/?a|tbd|todo)[>\]\s]*$/i;
const PLACEHOLDER_TOKEN_RE = /[<[]\s*(unknown|n\/?a|tbd|todo)\s*[>\]]/gi;

export function scrubPlaceholders(
  raw: Partial<Requirements>,
  userText: string,
): Partial<Requirements> {
  const isPlaceholder = (v: unknown): boolean =>
    typeof v === 'string' && PLACEHOLDER_VALUE_RE.test(v.trim()) && !userText.includes(v.trim());
  const out: Partial<Requirements> = structuredClone(raw);

  if (out.mcu !== undefined && isPlaceholder(out.mcu.part)) delete out.mcu.part;
  if (out.supply !== undefined) {
    for (const t of out.supply.transitions ?? []) {
      if (isPlaceholder(t.part)) delete t.part;
      if (isPlaceholder(t.inputPath)) delete t.inputPath;
    }
    if (out.supply.sourceHardware !== undefined) {
      out.supply.sourceHardware = out.supply.sourceHardware.filter((h) => !isPlaceholder(h.part));
    }
  }
  if (out.audio !== undefined) {
    if (isPlaceholder(out.audio.speakerPart)) delete out.audio.speakerPart;
    if (isPlaceholder(out.audio.amplifierPart)) delete out.audio.amplifierPart;
    if (out.audio.forbiddenSupport !== undefined) {
      out.audio.forbiddenSupport = out.audio.forbiddenSupport.filter((f) => !isPlaceholder(f));
    }
  }
  if (out.notes !== undefined) {
    if (isPlaceholder(out.notes)) {
      delete out.notes;
    } else if (!userText.includes('<UNKNOWN>')) {
      const cleaned = out.notes.replace(PLACEHOLDER_TOKEN_RE, '').replace(/ {2,}/g, ' ').trim();
      if (cleaned === '') delete out.notes;
      else out.notes = cleaned;
    }
  }
  return out;
}

/**
 * Direct-claim voltage repair (operator live review, defect 4): extraction must never derive a
 * destination rail or a transition's toVolts from the SOURCE voltage — the live failure turned a
 * bounded 4.8–6.2 V battery wired straight to VDD into an invented "4.8 V rail". When a
 * board-intrinsic (direct) claim's toVolts — or the railVolts — equals the source's min, max,
 * nominal, or midpoint AND the person never stated that number, the value is provably
 * source-derived: it is repaired to the controller FAMILY's documented logic voltage (the same
 * fact the interviewer prompt teaches: an ESP32 runs 3.3 V logic). The source range, the direct
 * path, and every refusal are preserved exactly; the safety verdict itself always comes from the
 * catalog's documented input limits, never from these numbers.
 */
const FAMILY_LOGIC_VOLTS: Partial<Record<string, number>> = {
  esp32: 3.3,
  esp8266: 3.3,
  rp2040: 3.3,
  stm32: 3.3,
  'atmega328-arduino': 5,
};

/**
 * A DIRECT connection stated in the person's own words — "straight to VDD", "directly to the
 * board's power input", "wired to VIN with no regulator". Deliberately requires an explicit
 * directness marker: an ordinary onboard-regulator claim ("the board's regulator steps it down")
 * is a conversion and must keep its transition.
 */
const DIRECT_CONNECTION_RE =
  /\b(straight|direct(ly)?)\b[^.?!]{0,40}\b(to|into)\b|\bno (regulator|converter|step[- ]down)\b|\bwithout (a )?(regulator|converter)\b|\bdo not use a (regulator|converter)\b/i;

const CONVERTER_REFUSAL_RE =
  /\bno (regulator|converter|step[- ]down)\b|\bwithout (a )?(regulator|converter)\b|\bdo not use a (regulator|converter)\b|\bdon'?t use a (regulator|converter)\b/i;

/**
 * Rewrite a board-intrinsic transition that is really a DIRECT source-to-input connection into
 * `supply.directInput` (operator live review of PR #93). The live defect: "four AA cells straight
 * to the Arduino's VDD, no regulator" extracted as a CONVERSION — "4.8–6.2 V → 5 V via the board's
 * own power input through VDD" — inventing both a mechanism and a destination rail the person
 * never requested. A conversion claim the person genuinely described (an onboard regulator) is
 * untouched; only an explicitly DIRECT arrangement moves, and it keeps its input path and its
 * refusal verbatim.
 */
export function normalizeDirectInput(
  raw: Partial<Requirements>,
  userText: string,
): Partial<Requirements> {
  const supply = raw.supply;
  if (supply === undefined) return raw;

  const out: Partial<Requirements> = structuredClone(raw);
  // ONE canonical boundary (operator manual review of PR #95): the rail cleanup below must run for
  // EVERY direct claim, however it arrived. The live regression was exactly this — extraction now
  // emits `directInput` itself (the prompt teaches it), the old early-return skipped the rewrite
  // AND the cleanup, and the derived rail came back with its phantom
  // "no described path supplies the declared N V rail" blocker.
  if (supply.directInput === undefined) {
    if (!DIRECT_CONNECTION_RE.test(userText)) return raw;
    const intrinsic = (supply.transitions ?? []).filter(
      (t) => t.via === 'board-intrinsic' && t.inputPath !== undefined,
    );
    if (intrinsic.length !== 1) return raw;
    const claim = (out.supply?.transitions ?? []).find(
      (t) => t.via === 'board-intrinsic' && t.inputPath !== undefined,
    );
    if (out.supply === undefined || claim?.inputPath === undefined) return raw;
    out.supply.transitions = (out.supply.transitions ?? []).filter((t) => t !== claim);
    if (out.supply.transitions.length === 0) delete out.supply.transitions;
    out.supply.directInput = {
      inputPath: claim.inputPath,
      ...(CONVERTER_REFUSAL_RE.test(userText) ? { converterRefused: true } : {}),
    };
  }
  if (out.supply === undefined) return raw;
  // A direct connection produces NO rail. A railVolts that merely echoes the controller's logic
  // voltage was derived, not requested (operator live review: the ESP32 review showed a declared
  // 3.3 V rail, the Arduino review a 5 V rail, each with a phantom "no path supplies it" blocker).
  // Drop it unless the person stated that rail themselves; 0 is the model's "unspecified".
  const logic = FAMILY_LOGIC_VOLTS[out.mcu?.family ?? ''];
  const railStated = (v: number): boolean =>
    new RegExp(`\\b${String(v).replace('.', '\\.')}\\s*(v|volts?)?\\s*(rail|logic)`, 'i').test(userText);
  if (out.supply.railVolts !== undefined && out.supply.railVolts === logic && !railStated(logic)) {
    // DELETE, never zero: a direct connection declares no rail, and `0` would assert a 0 V rail
    // that no downstream consumer may read as electrical evidence (operator ruling on PR #95).
    delete out.supply.railVolts;
  }
  return out;
}

export function normalizeDirectPower(
  raw: Partial<Requirements>,
  userText: string,
): Partial<Requirements> {
  const supply = raw.supply;
  const sv = supply?.sourceVolts;
  const logic = FAMILY_LOGIC_VOLTS[raw.mcu?.family ?? ''];
  if (supply === undefined || sv === undefined || logic === undefined) return raw;

  const derived = new Set<number>();
  for (const v of [sv.minVolts, sv.maxVolts, sv.nominalVolts]) {
    if (typeof v === 'number') derived.add(Math.round(v * 100));
  }
  if (typeof sv.minVolts === 'number' && typeof sv.maxVolts === 'number') {
    derived.add(Math.round(((sv.minVolts + sv.maxVolts) / 2) * 100));
  }
  // The user-literal exception must be RAIL-SHAPED ("a 4.8 volt rail"), not the bare number — the
  // source bounds themselves always appear in the text, and their presence proves nothing about
  // the destination.
  const statedAsRail = (v: number): boolean => {
    const escaped = String(v).replace('.', '\\.');
    return new RegExp(`\\b${escaped}\\s*(?:v|volts?)?\\s*(?:rail|logic)`, 'i').test(userText);
  };
  const sourceDerived = (v: unknown): v is number =>
    typeof v === 'number' &&
    v !== logic &&
    derived.has(Math.round(v * 100)) &&
    !statedAsRail(v);

  const out: Partial<Requirements> = structuredClone(raw);
  for (const t of out.supply?.transitions ?? []) {
    if (t.via === 'board-intrinsic' && sourceDerived(t.toVolts)) {
      t.toVolts = logic;
    }
  }
  if (out.supply !== undefined && sourceDerived(out.supply.railVolts)) {
    out.supply.railVolts = logic;
  }
  return out;
}

export function buildExtractionPrompt(
  transcript: Transcript,
  invalidTags?: string[],
  decisions?: readonly DecisionRecord[],
): string {
  const body = transcript.turns.map((t) => `${t.role}: ${t.content}`).join('\n');
  // The decision ledger (feat/conversation-efficiency): the CURRENT accepted state, rendered by the
  // same function the interviewer consumes. Absent/empty adds nothing — legacy prompts unchanged.
  const ledger =
    decisions === undefined || decisions.length === 0
      ? ''
      : `${renderDecisionLedger(decisions)}

Extraction rules for the ledger:
- Accepted decisions and BINDING constraints are the person's CURRENT requirements — extract them. An accepted assistant suggestion is the person's decision; apply it.
- Corrections apply in chronological precedence: superseded values must NOT appear anywhere in the extraction — extract only the current accepted state.
- A rejected suggestion is REJECTED information, not absent information: never re-add it. Information never discussed is simply absent.

`;
  // #47 corrective retry — the HONESTY CONSTRAINT lives in this text: the failed part goes to notes,
  // VERBATIM, never a similar-looking stand-in tag. For the rejected part this deliberately overrides the
  // base guidance's nearest-honest-tag line (the model already tried a tag and validation said no; notes
  // is the only honest landing place left). A notes-routed part is invisible to coverage (known, accepted
  // — the #42 Part 2b / #25 territory) but its io counts stay visible to the unaccounted-io backstop; a
  // silently swapped tag would misrepresent the design, which is worse than an omission.
  const correction =
    invalidTags === undefined || invalidTags.length === 0
      ? ''
      : `Correction — your previous extraction was rejected by validation:
${invalidTags.map((t) => `- functions[] contained "${t}", which is not one of the allowed tags.`).join('\n')}
- Use ONLY the allowed function tags. For each part that produced a rejected value: do not pick a similar-looking tag as a stand-in; record it verbatim in notes. Leaving it out of functions[] and recording it in notes is honest — a wrong-but-valid tag would silently misrepresent the design, which is worse than an omission.
- Everything else in the conversation must still be extracted normally.

`;
  // #22 Surface B — power/voltage guidance. The schema alone (rails?: Rail[]) does not tell the model that
  // supply.railVolts is the MCU's LOGIC voltage, not the INPUT voltage; without this, "ESP32 over USB"
  // flattens to railVolts:5 and the 3.3V ESP32 false-flags (the #35 bug). This teaches logic-vs-input and
  // when to populate rails[]. Single-voltage designs stay single-rail (no rails[]) — the common case, and
  // the shape the 34 frozen eval JSONs use.
  // #42 Part 1 — parts/function-tag guidance: a requested part captured ONLY as an io count is invisible to
  // omission detection (coverage + job-fitness quantify over TAGS), so every requested part must become a tag.
  return `Extract a Requirements object from this design conversation.

Power/voltage guidance:
- supply.railVolts is the microcontroller's LOGIC voltage — the voltage the MCU and its logic-level peripherals actually run at — which is NOT necessarily the input/supply voltage. An ESP32 or Raspberry Pi Pico plugged into 5V USB runs its logic at 3.3V (onboard regulator), so railVolts is 3.3, not 5. A classic Arduino Uno runs at 5V logic. Set railVolts to the logic voltage, never to the input voltage when they differ.
- When the design genuinely needs more than one voltage rail — for example a 5V peripheral such as a WS2812B strip or a servo alongside a 3.3V-logic microcontroller — populate supply.rails[] with each distinct rail (for example [{ "volts": 5 }, { "volts": 3.3 }]). Only add rails[] when a real second-voltage consumer exists; do not invent one.
- When everything in the design runs at a single voltage (for example a bare ESP32 on USB, or an all-3.3V sensor design), leave rails out entirely and set railVolts to that one logic voltage. This is the common case.

Power source and conversion guidance (claims, never proof):
- Never guess or infer the power source. When the person has not said what powers the project, set supply.source to "unspecified" — never default to usb or anything else. A wrong source type silently corrupts every downstream power decision; "unspecified" is honest and the review will ask.
- When a battery or supply is described, populate supply.sourceVolts: chemistry (one of: alkaline, nimh, li-ion, lifepo4) and cellCount when the person stated them; nominalVolts when only a number was said (for example "about 6V"); minVolts/maxVolts ONLY when an explicit or measured range was stated. Never invent or guess a range — an absent bound is honest, an invented one is not. Populating sourceVolts is REQUIRED whenever a battery powers the design and the conversation stated any of these facts: dropping a stated chemistry, cell count, or range makes the extraction incomplete and blocks the requirements review.
- When a regulator or voltage-conversion step is described — the board's own onboard regulator, or a separate converter part — record it in supply.transitions as a CLAIM: {toVolts, via: "board-intrinsic" or "part", part where named, inputPath where named (for example "VSYS"), fromVolts where stated}. A described conversion is what the person BELIEVES, not a verified fact; a deterministic step verifies claims against catalog data downstream. There is no way to mark a transition verified, and you must not imply one.
- Record a converter's part name EXACTLY as the person stated it — manufacturer and part number verbatim (for example "Traco Power TSR 1-2433"). Never paraphrase a named part into a generic description, never shorten it, and never set part to a description like "a step-down converter" — when the person truly named no part, leave part unset.
- Source HARDWARE is not a conversion path. A named battery holder (for example "Keystone Electronics 2478") goes in supply.sourceHardware as {role: "battery-holder", part: "<the name verbatim>"}. NEVER put a holder — or any part name — into a transition's inputPath: inputPath is ONLY a named electrical input pin or path on the CONVERTER or board, such as "VIN" or "VSYS". When the person names no input pin, leave inputPath unset — a converter with exactly one modeled input resolves it deterministically downstream; never guess a pin from nearby prose, another part's name, or the word "through".
- NEVER invent a converter, regulator, or conversion step the person did not describe. An explicit refusal — "do not use a regulator", "connect it directly" — is BINDING: record the direct arrangement in supply.directInput as {inputPath: "<the pin they named, e.g. VDD>", converterRefused: true when they refused one}, and put NOTHING in transitions for it. A direct connection is NOT a conversion: it has no destination rail and no toVolts, so never express it as a transition and never invent a voltage for it. The deterministic verification will judge whether that direct arrangement works; your job is to record it faithfully, not to fix it.
- Use transitions ONLY for a real conversion the person described — a separate converter part, or the board's own regulator stepping one voltage down to another. If they described a regulator or converter doing the work, that is a transition; if they described wiring the source straight to a pin, that is supply.directInput.
- The person's explicit statements OVERRIDE assistant suggestions. When an assistant turn proposed a different arrangement (for example adding a step-down converter) and the person declined it or never accepted it, extract what the PERSON stated — an assistant suggestion never replaces an explicit user constraint.
- Never replace a stated minimum-maximum range with a midpoint, an average, or a single number: "somewhere between 4.8 and 6.2 volts" extracts as minVolts 4.8 and maxVolts 6.2. A fromVolts midpoint (for example 5.5) loses the range the safety decision needs and must not stand in for the stated bounds.
- For a DIRECT source-to-input claim ("straight to VDD"), the transition's toVolts is the LOGIC rail that input feeds (3.3 for an ESP32-family board), and never set toVolts or railVolts to the source's minimum, maximum, midpoint, or nominal voltage — the person requested a bounded source into a named input, not a new rail at the battery's voltage. The deterministic check compares the SOURCE RANGE against the input's documented limits from the catalog; an invented destination voltage corrupts that comparison.
- An explicit controller-pin reference ("ESP32 VDD", "Pico VSYS", "Arduino VIN") resolves mcu.family even when no exact module was named — set the family accordingly and leave mcu.part unset until a specific board or module is stated.
- Still populate railVolts/rails[] per the power/voltage guidance above; sourceVolts and transitions describe how those rails are supposedly FED, and never replace them.

Parts and function-tag guidance:
- Every physical part or component the person requested or agreed to MUST be represented: as a function tag when one genuinely names it, otherwise verbatim in notes. The io counts describe PIN USAGE and NEVER substitute for representing a part — a part captured only as an io count silently disappears from the parts list.
- Example: three potentiometers for joint feedback -> functions[] includes "potentiometer" (io.analogIn may also be 3; the count complements the tag, never replaces it).
- A tag ASSERTS the part is that thing. Use a tag ONLY for parts genuinely of that kind — a keypad is NOT a button, a manual power switch is NOT a relay, a microphone is NOT a speaker. When no tag names the part, put NO tag for it: record the part verbatim in notes and keep its pins in the io counts. Unrepresentable parts are reported honestly downstream; a wrong-but-plausible tag silently misrepresents the design, which is worse than an omission.
- Audio: a speaker is "speaker"; a separate audio amplifier or amplifier module driving it is "audio-amplifier" — extract BOTH tags when both are discussed. These tags describe HARDWARE only. A simple beep, tone, or alarm sound generated by the controller is within the speaker/amplifier tags' scope.

Audio intent guidance (structured, BINDING where explicit):
- Whenever audio output is discussed, populate the audio object. Set audio.capability to exactly what was requested: "simple-tone" for beeps/tones/alarms the controller generates; "music-playback" for music, songs, recorded audio clips, or MP3/WAV playback; "voice" for speech/voice audio. Music, voice, and recorded audio are NOT satisfied by a speaker and amplifier — capturing the capability honestly is what lets the review say so; never downgrade a music request to "simple-tone".
- A NAMED speaker goes in audio.speakerPart and a NAMED amplifier in audio.amplifierPart, verbatim (manufacturer and part number exactly as spoken, e.g. "Same Sky CDS-25148-L100", "TPA711") — alongside the function tags, never instead of them.
- A tone played through a NAMED speaker or amplifier is NOT a buzzer: never tag "buzzer" unless the person asked for an actual buzzer part. Explicit speaker/amplifier hardware OVERRIDES any generic tone-to-buzzer default.
- An explicit direct-wiring claim ("connect the speaker straight to the GPIO pin") sets audio.directToController: true. An explicit amplifier refusal ("do not use an amplifier", "no amp") sets audio.amplifierRefused: true — this is BINDING: never invent an amplifier, never record one the person refused, and never let an assistant suggestion override the person's refusal. The deterministic verification judges whether the direct arrangement works; your job is to record it faithfully.
- Hardware the person explicitly forbade ("no SD card", "no decoder", "no codec") goes in audio.forbiddenSupport verbatim — never invent forbidden hardware, and never drop the refusal.
- Do not declare io counts the conversation did not establish: the tone line into an amplifier is covered by the audio-amplifier function (io.pwmOut at most) — never add digitalIn/digitalOut counts for the controller's own internal capabilities.
- functionCounts: for every tag in functions[], record how many of THAT part the person asked for (for example {"button": 2}). Distinct part types sharing a pin type must never merge into one tag's count — the io counts may legitimately exceed the sum of functionCounts, and the difference is surfaced honestly downstream.
- Do not drop a tag because you doubt the catalog has such a part — unavailable parts are reported honestly downstream; represent what was requested.
- Never emit placeholder text: never write <UNKNOWN>, UNKNOWN, N/A, TBD, or TODO as a part name, value, or note. When something was not stated, leave the optional field unset entirely — absence is honest, a placeholder is not. The ONLY exception is text the person literally typed as a requested label.

${ledger}${correction}Conversation:
${body}`;
}

export class LlmConversationModule implements ConversationModule {
  constructor(private readonly llm: LlmClient) {}

  async extract(
    transcript: Transcript,
    priorInvalidTags: string[] = [],
    decisions?: readonly DecisionRecord[],
  ): Promise<Requirements> {
    // #49 pre-seed: known-bad values from EARLIER failed generations put the corrective guidance in
    // attempt 1 — the recovery message's "I'll keep them in the design notes" is mechanically honest
    // because the next /done extraction is ALREADY instructed to route those parts to notes.
    const prior = [...new Set(priorInvalidTags)];
    const first = await this.attempt(buildExtractionPrompt(transcript, prior, decisions), transcript);
    if (first.valid) {
      return first.req;
    }
    // #47: ONE automatic retry, ONLY on a NEW enum-violation at /functions/N — the model invented a tag,
    // and the corrective guidance names every violating value and routes those parts to notes. Every
    // other failure class goes straight to the recoverable error: a generic retry could mask schema-drift
    // bugs. #49: the thrown invalidTags is the UNION across prior + both attempts — the live run's
    // nameless message came from discarding the first attempt's values when the retry failed differently.
    const firstTags = invalidFunctionTags(first.errors, first.req);
    const known = union(prior, firstTags);
    if (firstTags.length === 0) {
      throw new ExtractionValidationError(first.errors, known);
    }
    const second = await this.attempt(buildExtractionPrompt(transcript, known, decisions), transcript);
    if (second.valid) {
      return second.req;
    }
    throw new ExtractionValidationError(
      second.errors,
      union(known, invalidFunctionTags(second.errors, second.req)),
    );
  }

  /** One structured call + placeholder scrub + defaults + structural validation — the unit the
   *  retry repeats. The scrub runs BEFORE defaults so a dropped placeholder field is honestly
   *  absent, judged against the person's own words only. */
  private async attempt(
    prompt: string,
    transcript: Transcript,
  ): Promise<{ valid: boolean; errors: string[]; req: Requirements }> {
    const raw = await this.llm.extractStructured<Partial<Requirements>>(prompt, 'Requirements');
    const userText = transcript.turns
      .filter((t) => t.role === 'user')
      .map((t) => t.content)
      .join('\n');
    const req = applyRequirementsDefaults(
      // Order matters: move a direct connection OUT of the transition list first, then repair any
      // source-derived voltage left on a genuine conversion claim.
      normalizeDirectPower(normalizeDirectInput(scrubPlaceholders(raw, userText), userText), userText),
    );
    const result = validateRequirements(req);
    return { valid: result.valid, errors: result.errors, req };
  }
}
