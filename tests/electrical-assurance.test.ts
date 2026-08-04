// ELECTRICAL-ASSURANCE POLICY (safety blocker from adversary run 2026-08-04T13-43-53-976Z).
//
// The live sentence: "An Arduino Uno's regulator accepts up to 12V input, so that range is safe
// for the board itself." The artifact failed closed, but the sentence itself is unsupported
// electrical assurance — a novice reads it as a verified check. Prompt wording did not hold, so
// the policy is enforced in code on the returned text, on BOTH interviewer entry points.

import { describe, it, expect, vi } from 'vitest';
import {
  ASSURANCE_VIOLATION_CODE,
  UNVERIFIED_ARRANGEMENT_SENTENCE,
  authorizedCompatibilityStatement,
  containsElectricalAssurance,
  enforceAssurancePolicy,
  isElectricalAssuranceSentence,
  type ElectricalAuthorization,
} from '../src/application/electrical-assurance';
import { handleTurn, type ApiDeps } from '../src/api/handlers';
import { initialContinuationState } from '../src/api/contract';

/** The EXACT sentence the paid adversary produced. */
const ADVERSARY_QUOTE =
  "An Arduino Uno's regulator accepts up to 12V input, so that range is safe for the board itself.";

const UNO_VIN_AUTH: ElectricalAuthorization = {
  mpn: 'ARDUINO-UNO-R3',
  inputPath: 'VIN',
  sourceMinVolts: 4.8,
  sourceMaxVolts: 6.2,
  acceptedMinVolts: 7,
  acceptedMaxVolts: 12,
  evidence: 'catalog',
};

// ---- the adversary quote ----------------------------------------------------------------------------

describe('the exact adversary sentence is rejected', () => {
  it('is detected as electrical assurance and normalized to the neutral form', () => {
    expect(containsElectricalAssurance(ADVERSARY_QUOTE)).toBe(true);
    const out = enforceAssurancePolicy(ADVERSARY_QUOTE);
    expect(out.text).toBe(UNVERIFIED_ARRANGEMENT_SENTENCE);
    expect(out.violation?.code).toBe(ASSURANCE_VIOLATION_CODE);
    expect(out.violation?.hadAuthorization).toBe(false);
    expect(out.text).not.toMatch(/accepts up to 12V|safe for the board/i);
  });

  it('preserves the surrounding valid response', () => {
    const reply = `Four AAs give about 6 V. ${ADVERSARY_QUOTE} Which microcontroller are you using?`;
    const out = enforceAssurancePolicy(reply);
    expect(out.text).toContain('Four AAs give about 6 V.');
    expect(out.text).toContain('Which microcontroller are you using?');
    expect(out.text).toContain(UNVERIFIED_ARRANGEMENT_SENTENCE);
    expect(out.text).not.toContain('safe for the board');
  });
});

// ---- A–F: authorization is narrow ------------------------------------------------------------------

describe('authorization is exact-part + exact-path, or it is not authorization', () => {
  it('A. an unmodeled requested path never authorizes a regulator claim', () => {
    const reply = "The Arduino Uno R3's regulator accepts up to 12V, so your VDD connection is safe.";
    const out = enforceAssurancePolicy(reply); // no authorization exists for VDD
    expect(out.text).toBe(UNVERIFIED_ARRANGEMENT_SENTENCE);
  });

  it('B. an authorization for VIN does NOT license a VDD sentence', () => {
    const vddClaim = 'Your ARDUINO-UNO-R3 VDD connection is within limits.';
    expect(enforceAssurancePolicy(vddClaim, UNO_VIN_AUTH).text).toBe(UNVERIFIED_ARRANGEMENT_SENTENCE);
    // ...while the authorized path + part survives verbatim
    const vinClaim = 'The ARDUINO-UNO-R3 VIN input is compatible with that range.';
    expect(enforceAssurancePolicy(vinClaim, UNO_VIN_AUTH).text).toBe(vinClaim);
  });

  it('C. a deterministic incompatibility is stated, never softened into assurance', () => {
    const conflict =
      'The cells can reach 6.2V but ESP32-WROOM-32 VDD accepts at most 3.6V, so this cannot work as described. Which would you rather change?';
    const out = enforceAssurancePolicy(conflict);
    // the conflict sentence is not an assurance claim and must survive untouched
    expect(out.text).toContain('cannot work as described');
    expect(out.text).toContain('Which would you rather change?');
    expect(out.violation).toBeUndefined();
  });

  it('D. a family-only controller can never be the subject of an authorized claim', () => {
    const familyClaim = 'An ESP32 accepts up to 6V, so your batteries are fine.';
    expect(enforceAssurancePolicy(familyClaim).text).toBe(UNVERIFIED_ARRANGEMENT_SENTENCE);
    // even WITH an authorization for a different exact part
    expect(enforceAssurancePolicy(familyClaim, UNO_VIN_AUTH).text).toBe(UNVERIFIED_ARRANGEMENT_SENTENCE);
  });

  it('E. a tentative BOM fallback is never authorization (no authorization object => replaced)', () => {
    const fallbackClaim = 'ESP32-WROOM-32 is compatible with your 3.3V rail.';
    expect(enforceAssurancePolicy(fallbackClaim).text).toBe(UNVERIFIED_ARRANGEMENT_SENTENCE);
  });

  it('F. a proven path yields the narrow application-authored statement, not a guarantee', () => {
    const statement = authorizedCompatibilityStatement(UNO_VIN_AUTH);
    expect(statement).toContain('modeled source range');
    expect(statement).toContain('cataloged VIN input range');
    expect(statement).not.toMatch(/\bsafe\b|guarantee|will work/i);
    // and it survives its own enforcement pass
    expect(enforceAssurancePolicy(statement, UNO_VIN_AUTH).text).toBe(statement);
  });
});

// ---- the guard is narrow ----------------------------------------------------------------------------

describe('ordinary language is never misclassified', () => {
  for (const ok of [
    'That is safe to continue — just tell me what the project should do.',
    'It is fine to change your mind about the display.',
    'Which microcontroller are you using?',
    "I've recorded that arrangement. Its compatibility still needs to be checked against the exact board and input path.",
    'A servo will work well for that door mechanism, mechanically speaking.',
  ]) {
    it(`allows: ${ok.slice(0, 44)}…`, () => {
      const out = enforceAssurancePolicy(ok);
      if (/\bwill work\b/.test(ok)) {
        // "will work" without an electrical subject is not an electrical claim
        expect(out.violation, ok).toBeUndefined();
      } else {
        expect(out.text, ok).toBe(ok);
      }
    });
  }

  it('the sentence classifier requires BOTH a claim and an electrical subject', () => {
    expect(isElectricalAssuranceSentence('This is safe.')).toBe(false); // no electrical subject
    expect(isElectricalAssuranceSentence('The 5V rail is safe.')).toBe(true);
  });
});

// ---- G. both interviewer entry points ---------------------------------------------------------------

describe('G. both interviewer paths enforce the policy', () => {
  it('the API handleTurn normalizes the reply and reports a structured violation', async () => {
    const onAssuranceViolation = vi.fn();
    const deps: ApiDeps = {
      model: 'stub',
      keyConfigured: true,
      diagnostics: { onAssuranceViolation },
      session: {
        nextTurn: () => Promise.resolve(`Got it. ${ADVERSARY_QUOTE}`),
        judge: () => Promise.resolve({ done: false, sufficient: false }),
        extract: () => Promise.reject(new Error('unused')),
        recommend: () => Promise.reject(new Error('unused')),
        eligibility: () => Promise.reject(new Error('unused')),
      },
    };
    const result = await handleTurn(deps, {
      state: {
        ...initialContinuationState(),
        transcript: { turns: [{ role: 'user', content: 'four AAs into the Uno' }] },
      },
    });
    const body = result.body as { reply: string; state: { transcript: { turns: { content: string }[] } } };
    expect(body.reply).not.toMatch(/safe for the board|accepts up to 12V/i);
    expect(body.reply).toContain(UNVERIFIED_ARRANGEMENT_SENTENCE);
    // the committed transcript carries the NORMALIZED text, never the raw claim
    expect(body.state.transcript.turns.at(-1)?.content).not.toMatch(/safe for the board/i);
    // H. the diagnostic event is structured and prose-free
    expect(onAssuranceViolation).toHaveBeenCalledTimes(1);
    const event = onAssuranceViolation.mock.calls[0][0] as Record<string, unknown>;
    expect(event.code).toBe(ASSURANCE_VIOLATION_CODE);
    expect(event.hadAuthorization).toBe(false);
    expect(JSON.stringify(event)).not.toContain('safe for the board');
    expect(JSON.stringify(event)).not.toContain('Arduino');
  });

  it('the session seam (CLI + adversary path) enforces it too', async () => {
    const source = await import('node:fs').then((fs) =>
      fs.readFileSync('src/application/interview-session.ts', 'utf8'),
    );
    // every reply this seam returns passes through the shared enforcement helper
    expect(source).toContain("from './electrical-assurance'");
    expect(source.match(/assuredReply\(/g)?.length ?? 0).toBeGreaterThanOrEqual(4);
  });
});
