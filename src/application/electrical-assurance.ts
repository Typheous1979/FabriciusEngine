// ELECTRICAL-ASSURANCE POLICY — the shared enforcement seam every interviewer path passes through.
//
// The adversary produced: "An Arduino Uno's regulator accepts up to 12V input, so that range is
// safe for the board itself." The artifact still failed closed, but the SENTENCE is unsupported
// electrical assurance: nothing deterministic had authorized it, and a novice reading it would
// believe their arrangement was checked. Prompt wording alone demonstrably does not stop this, so
// the rule is enforced in code, on the returned text, on every path.
//
// THE INVARIANT: a specific electrical arrangement may be described as verified-compatible ONLY
// when a deterministic assessment authorized that exact claim — exact canonical part, exact
// requested input path, complete bounded source range, modeled path evidence, a satisfied verdict,
// and no unresolved authoritative blockers. A known board with an unmodeled path is not
// authorization; a modeled path is not authorization for a DIFFERENT path; a tentative BOM
// fallback is never authorization.

/** What a deterministic assessment authorizes — the ONLY thing that licenses compatibility language. */
export interface ElectricalAuthorization {
  /** Canonical catalog identity, established in Requirements (never a family fallback). */
  mpn: string;
  /** The exact input path that was requested AND assessed. */
  inputPath: string;
  sourceMinVolts: number;
  sourceMaxVolts: number;
  acceptedMinVolts: number;
  acceptedMaxVolts: number;
  /** The catalog evidence string from the assessor. */
  evidence: string;
}

/** The application-authored sentence for a PROVEN arrangement. Deliberately narrow: it states the
 *  modeled comparison and nothing broader — no "safe", no guarantee, no extrapolation. */
export function authorizedCompatibilityStatement(a: ElectricalAuthorization): string {
  return `The modeled source range (${a.sourceMinVolts}–${a.sourceMaxVolts} V) is compatible with ${a.mpn}'s cataloged ${a.inputPath} input range (${a.acceptedMinVolts}–${a.acceptedMaxVolts} V).`;
}

/** The neutral replacement when nothing deterministic authorizes a claim. */
export const UNVERIFIED_ARRANGEMENT_SENTENCE =
  "I've recorded that arrangement. Its compatibility still needs to be checked against the exact board and input path.";

/** Structured code for the diagnostic event. */
export const ASSURANCE_VIOLATION_CODE = 'electrical-assurance-unauthorized';

/** Structured code for a false claim about what Requirements Review will do. */
export const REVIEW_AUTHORITY_VIOLATION_CODE = 'review-authority-overclaim';

/** The authored replacement for a false review-authority promise (operator manual review). */
export const UNRESOLVED_IDENTITY_SENTENCE =
  "I've recorded that the exact board is unknown. It will remain an unresolved item in Requirements Review, and generation will stay blocked until an exact supported part is established.";

/**
 * FALSE REVIEW-AUTHORITY claims. Requirements Review REPORTS deterministic findings — it never
 * names, chooses, discovers, looks up or fills in a part the person did not establish. The live
 * review produced "the requirements review will name it for you" to a person who had just said
 * they did not know their board, which is simply untrue and sends them to a screen that cannot
 * help. Matched narrowly: a review/step subject plus a resolving verb aimed at an identity.
 */
const REVIEW_AUTHORITY_PATTERNS: RegExp[] = [
  /\b(requirements\s+)?review\b[^.?!]{0,60}\b(will|can|should|'ll)\b[^.?!]{0,40}\b(name|choose|pick|select|identify|determine|figure out|find|fill in|resolve|look up|tell you which)\b/i,
  /\b(next step|the review|it)\b[^.?!]{0,30}\bwill\b[^.?!]{0,30}\b(name|choose|pick|select|identify|determine|find)\b[^.?!]{0,25}\b(it|one|the (exact )?(board|part|module))\b/i,
];

export function isReviewAuthorityOverclaim(sentence: string): boolean {
  return REVIEW_AUTHORITY_PATTERNS.some((re) => re.test(sentence));
}

/**
 * Claim verbs/phrases that assert electrical fitness. Matched only when they occur in an
 * ELECTRICAL subject context (below) — "safe to continue", "it's fine to ask me anything" and other
 * ordinary uses must never be classified as electrical assurance.
 */
const CLAIM_PATTERNS: RegExp[] = [
  /\b(is|are|it'?s|that'?s|you'?re|will be|would be)\s+(perfectly\s+|totally\s+|completely\s+)?(safe|suitable|fine|compatible|protected|okay|ok)\b/i,
  /\bsafe\s+(for|to\s+(use|wire|connect|plug|power))\b/i,
  /\b(within|inside|under)\s+(the\s+)?(limits?|range|spec(ification)?s?)\b/i,
  /\baccepts?\s+(up\s+to\s+)?[\d.]+\s*v\b/i,
  /\bcan\s+(handle|take|accept)\s+(up\s+to\s+)?[\d.]+\s*v\b/i,
  /\b(will|should)\s+work\b/i,
  /\b(guaranteed|electrically valid|proven safe)\b/i,
  /\bprotected\s+by\s+the\s+(onboard\s+)?regulator\b/i,
  /\b(handles?|steps?\s+(it\s+)?down|regulates?)\s+[^.?!]{0,30}\bfor\s+you\b/i,
];

/** The subject must be electrical for a claim to count — this is what keeps the guard narrow. */
const ELECTRICAL_SUBJECT =
  /\b(volt|voltage|\d\s*v\b|[\d.]+v\b|rail|regulator|vdd|vin|vsys|vbus|3v3|5v|supply|power|input range|board|cell|batter|current|mah|amp)/i;

/**
 * Split into sentences, keeping terminators. A terminator only counts when whitespace follows, so
 * a DECIMAL VOLTAGE ("3.3V", "6.2 V") never splits a sentence — that bug hid a real claim
 * ("… is compatible with your 3.3V rail") from the classifier by stranding its electrical subject
 * in a separate fragment.
 */
function sentencesOf(text: string): string[] {
  const parts = text.split(/(?<=[.!?])\s+/);
  return parts.length > 0 ? parts : [text];
}

/** True when this SENTENCE asserts electrical fitness (claim verb + electrical subject). */
export function isElectricalAssuranceSentence(sentence: string): boolean {
  if (!ELECTRICAL_SUBJECT.test(sentence)) return false;
  return CLAIM_PATTERNS.some((re) => re.test(sentence));
}

/** True when the text contains at least one such sentence. */
export function containsElectricalAssurance(text: string): boolean {
  return sentencesOf(text).some(isElectricalAssuranceSentence);
}

/**
 * Does the authorization actually license THIS sentence? Only when the sentence is about the very
 * part and path that were assessed — an authorization for VSYS never licenses a VDD claim, and an
 * authorization for one board never licenses a sentence naming another.
 */
function authorizes(sentence: string, auth: ElectricalAuthorization | undefined): boolean {
  if (auth === undefined) return false;
  const s = sentence.toLowerCase();
  const mentionsOtherPath = /\b(vdd|vin|vsys|vbus|3v3)\b/i
    .exec(s)?.[0]
    ?.toLowerCase();
  if (mentionsOtherPath !== undefined && mentionsOtherPath !== auth.inputPath.toLowerCase()) {
    return false;
  }
  return s.includes(auth.mpn.toLowerCase());
}

export interface AssuranceEnforcement {
  text: string;
  /** Present when at least one sentence was replaced. */
  violation?: {
    code: string;
    /** The offending CLAIM SHAPE only — never the raw sentence (diagnostics stay prose-free). */
    matchedPatterns: number;
    hadAuthorization: boolean;
  };
}

/**
 * Enforce the policy on assistant text before it is returned. Unauthorized assurance sentences are
 * replaced with the neutral unverified form; everything else is preserved verbatim. Never silently
 * allowed on the grounds that generation is blocked later — the sentence itself is the harm.
 */
export function enforceAssurancePolicy(
  text: string,
  auth?: ElectricalAuthorization,
): AssuranceEnforcement {
  const parts = sentencesOf(text);
  let replaced = 0;
  let overclaims = 0;
  const out = parts.map((sentence) => {
    // A false promise about what the review will DO is its own harm: it sends the person to a
    // screen that cannot resolve what they were told it would.
    if (isReviewAuthorityOverclaim(sentence)) {
      overclaims += 1;
      return UNRESOLVED_IDENTITY_SENTENCE;
    }
    if (!isElectricalAssuranceSentence(sentence) || authorizes(sentence, auth)) {
      return sentence;
    }
    replaced += 1;
    return UNVERIFIED_ARRANGEMENT_SENTENCE;
  });
  if (replaced === 0 && overclaims === 0) {
    return { text };
  }
  return {
    text: out.join(' ').trim(),
    violation: {
      code: replaced > 0 ? ASSURANCE_VIOLATION_CODE : REVIEW_AUTHORITY_VIOLATION_CODE,
      matchedPatterns: replaced + overclaims,
      hadAuthorization: auth !== undefined,
    },
  };
}
