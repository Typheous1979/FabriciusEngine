// #47 — the recoverable interview session, loop tier. The observed defect: a failed generation killed the
// process and destroyed a 25-turn transcript. These lock the post-failure session behavior the operator
// chartered: the transcript SURVIVES a failed generation; the first turn after a failure GENUINELY reaches
// the interviewer (the completion judgment is skipped once — the latch reset, so a stale "done" judgment
// cannot instantly re-terminate past the user); judging then resumes normally; and /done after a failure
// re-runs generation over the FULL transcript including every turn added since. Deterministic — the deps
// are stubs; the module-tier retry mechanics live in tests/extraction-recovery.test.ts.

import { describe, it, expect } from 'vitest';
import { runInterviewSession, type GenerateOutcome } from '../src/cli/interview-session';
import type { CompletionJudgment } from '../src/shared/models';
import type { Transcript } from '../src/modules/conversation/conversation-module';

const CONTINUE: CompletionJudgment = { done: false, sufficient: false, missing: 'most things' };
const DONE: CompletionJudgment = { done: true, sufficient: true };

/** Scripted stdin: returns each line in order ('/quit' safety net so an over-asking loop cannot hang). */
function scriptedIo(lines: string[]) {
  const said: string[] = [];
  let i = 0;
  return {
    io: {
      ask: () => Promise.resolve(lines[i++] ?? '/quit'),
      say: (line: string) => {
        said.push(line);
      },
    },
    said,
  };
}

/** Recording deps: judgments and outcomes are consumed in order; every call snapshots the transcript. */
function recordingDeps(judgments: CompletionJudgment[], outcomes: GenerateOutcome[]) {
  const judgeSeen: string[][] = [];
  const nextTurnSeen: { turns: string[]; missing: string | undefined }[] = [];
  const generateSeen: string[][] = [];
  const contents = (t: Transcript) => t.turns.map((turn) => turn.content);
  return {
    deps: {
      nextTurn: (t: Transcript, missing?: string) => {
        nextTurnSeen.push({ turns: contents(t), missing });
        return Promise.resolve(`reply-${nextTurnSeen.length}`);
      },
      judge: (t: Transcript) => {
        judgeSeen.push(contents(t));
        const j = judgments.shift();
        if (j === undefined) throw new Error('judge called more often than the test scripted');
        return Promise.resolve(j);
      },
      generate: (t: Transcript, print: (line: string) => void) => {
        generateSeen.push(contents(t));
        const o = outcomes.shift();
        if (o === undefined) throw new Error('generate called more often than the test scripted');
        if (o.ok) print('ARTIFACT');
        return Promise.resolve(o);
      },
    },
    judgeSeen,
    nextTurnSeen,
    generateSeen,
  };
}

const FAIL: GenerateOutcome = { ok: false, message: 'RECOVERY-MESSAGE' };
const OK: GenerateOutcome = { ok: true };

describe('runInterviewSession — the session survives a failed generation (#47)', () => {
  it('failure -> message said, transcript kept; the next turn SKIPS the judgment and reaches the interviewer; /done regenerates over the FULL transcript', async () => {
    const { io, said } = scriptedIo([
      'A robot arm with three DC motors',
      '/done',
      'the motor driver is an L298N dual H-bridge',
      '/done',
    ]);
    const { deps, judgeSeen, nextTurnSeen, generateSeen } = recordingDeps([CONTINUE], [FAIL, OK]);

    const transcript = await runInterviewSession(deps, io);

    // the failure was surfaced, not fatal
    expect(said.some((l) => l.includes('RECOVERY-MESSAGE'))).toBe(true);
    // the judgment ran ONLY for the pre-failure turn — the post-failure turn skipped it (latch reset)
    expect(judgeSeen).toHaveLength(1);
    // the post-failure turn genuinely reached the interviewer, with the new content in view
    const last = nextTurnSeen[nextTurnSeen.length - 1];
    expect(last.turns).toContain('the motor driver is an L298N dual H-bridge');
    expect(last.missing).toBeUndefined();
    // /done after the failure re-ran generation over the FULL transcript: old + new turns
    expect(generateSeen).toHaveLength(2);
    expect(generateSeen[1]).toContain('A robot arm with three DC motors');
    expect(generateSeen[1]).toContain('the motor driver is an L298N dual H-bridge');
    expect(generateSeen[1].length).toBeGreaterThan(generateSeen[0].length);
    // the returned transcript survived the whole episode
    expect(transcript.turns.map((t) => t.content)).toContain('A robot arm with three DC motors');
  });

  it('after the one-turn reset, judging RESUMES: a later judged-done re-runs generation (no /done needed)', async () => {
    const { io } = scriptedIo(['build a clock', '/done', 'a rephrased detail', 'ok generate it now']);
    const { deps, judgeSeen, generateSeen } = recordingDeps([CONTINUE, DONE], [FAIL, OK]);

    await runInterviewSession(deps, io);

    // turn 1 judged (continue); the post-failure turn skipped; the following turn judged again -> done
    expect(judgeSeen).toHaveLength(2);
    expect(judgeSeen[1]).toContain('ok generate it now');
    expect(generateSeen).toHaveLength(2);
    expect(generateSeen[1]).toContain('a rephrased detail');
  });

  it('/quit after a failure exits deliberately with the transcript intact (never a crash path)', async () => {
    const { io, said } = scriptedIo(['hello there', '/done', '/quit']);
    const { deps, generateSeen } = recordingDeps([CONTINUE], [FAIL]);

    const transcript = await runInterviewSession(deps, io);

    expect(generateSeen).toHaveLength(1);
    expect(said.some((l) => l.includes('RECOVERY-MESSAGE'))).toBe(true);
    expect(transcript.turns.map((t) => t.content)).toContain('hello there');
  });
});

describe('runInterviewSession — relocated-loop guards (#39 semantics preserved byte-for-byte)', () => {
  it('opening turn: the interviewer speaks first from the empty transcript', async () => {
    const { io, said } = scriptedIo(['an esp32 temperature logger']);
    const { deps, nextTurnSeen } = recordingDeps([DONE], [OK]);

    await runInterviewSession(deps, io);

    expect(nextTurnSeen[0].turns).toEqual([]); // called on the empty transcript
    expect(said[0]).toContain('reply-1'); // and said before anything else
    expect(said.some((l) => l.includes('ARTIFACT'))).toBe(true);
  });

  it('ONE prompt-back per interview: missing threads into nextTurn once; a repeated done is respected', async () => {
    const { io } = scriptedIo(['a thing, done', 'yes, really done']);
    const promptBack: CompletionJudgment = { done: true, sufficient: false, missing: 'power' };
    const { deps, nextTurnSeen, generateSeen } = recordingDeps([promptBack, promptBack], [OK]);

    await runInterviewSession(deps, io);

    expect(nextTurnSeen.filter((c) => c.missing === 'power')).toHaveLength(1);
    expect(generateSeen).toHaveLength(1); // the second done judgment terminated (no nag loop)
  });

  it('/done bypasses the judgment entirely (the deterministic override)', async () => {
    const { io } = scriptedIo(['/done']);
    const { deps, judgeSeen, generateSeen } = recordingDeps([], [OK]);

    await runInterviewSession(deps, io);

    expect(judgeSeen).toHaveLength(0);
    expect(generateSeen).toHaveLength(1);
  });
});
