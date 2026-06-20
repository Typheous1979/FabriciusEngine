// JudgeClient — the LLM-judge tier interface (ADR-0007). The judge is reserved for the genuine
// "appropriateness" residue that cannot be reduced to a deterministic check (ADR-0004); it is NEVER
// asked a holistic "is this correct?". Each rubric assertion carries a citation (oracle-integrity).
//
// Config (ADR-0007): temp ≈ 0.4, N = 5 samples, aggregate by mean, REPORT VARIANCE (the variance is
// ε for M3 stall-detection, ADR-0009). Model + version are pinned. The only judge that runs in CI is
// the deterministic MockJudgeClient; the real PinnedJudgeClient (increment 8) is env-gated out of CI.

export interface JudgeDescriptor {
  model: string; // 'mock' in CI; a pinned real model id only in a human/nightly calibration run
  version: string;
  temperature: number;
  samples: number; // N
}

export interface JudgeAssertion {
  id: string;
  statement: string; // the appropriateness question, phrased for a yes/appropriate answer
  citationRef: string; // grounding reference — mandatory for a rubric assertion (oracle-integrity)
}

export interface JudgeRequest {
  assertion: JudgeAssertion;
  artifactSummary: string; // textual rendering of the {bom, netlist} under judgement
}

export interface JudgeSample {
  score: number; // [0,1] — one sample's verdict (1 = fully appropriate)
  rationale?: string;
}

export interface JudgeClient {
  readonly descriptor: JudgeDescriptor;
  /**
   * Draw ONE sample for one assertion. The aggregator calls this `descriptor.samples` times.
   * `sampleIndex` lets a deterministic mock vary its samples; a real client may ignore it (each call
   * is an independent temp-0.4 draw).
   */
  sample(request: JudgeRequest, sampleIndex: number): Promise<JudgeSample>;
}
