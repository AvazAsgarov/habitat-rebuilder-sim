/** Plays a match to judge without a picture, faster than real time. */
import { createWorld } from '../../sim';
import type { Clip } from '../clips';
import { judgedOptions } from '../judging';
import type { Violation } from '../judging/calls';
import { Session } from '../session';
import type { SessionOptions } from '../types';

export interface JudgedPlay {
  /** What there is to call. */
  readonly log: readonly Violation[];
  /** The scenes of the replay. */
  readonly clips: readonly Clip[];
}

/** The whole match, or one that ends after so many `seconds`. */
export async function playJudged(
  numberOrOptions: number | SessionOptions,
  seconds = Infinity,
): Promise<JudgedPlay> {
  const options =
    typeof numberOrOptions === 'number' ? judgedOptions(numberOrOptions) : numberOrOptions;
  const session = await Session.create(options, createWorld);
  const truth = session.truth!;
  while (!session.isOver && truth.known < seconds) session.step();
  session.finish();
  while (!session.isOver) session.step();
  const { log } = truth;
  const { clips } = session.review();
  session.dispose();
  return { log, clips };
}
