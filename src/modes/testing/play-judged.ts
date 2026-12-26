/** Plays a match to judge without a picture, faster than real time. */
import { createWorld } from '../../sim';
import { judgedOptions } from '../judging';
import type { Violation } from '../judging/calls';
import { Session } from '../session';
import type { SessionOptions } from '../types';

/** What there is to call, up to the end or in the first `seconds` only. */
export async function playJudged(
  numberOrOptions: number | SessionOptions,
  seconds = Infinity,
): Promise<readonly Violation[]> {
  const options =
    typeof numberOrOptions === 'number' ? judgedOptions(numberOrOptions) : numberOrOptions;
  const session = await Session.create(options, createWorld);
  const truth = session.truth!;
  while (!session.isOver && truth.known < seconds) session.step();
  const log = truth.log.filter(({ time }) => time < seconds);
  session.dispose();
  return log;
}
