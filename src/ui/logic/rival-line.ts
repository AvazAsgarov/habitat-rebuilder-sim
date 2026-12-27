/** Why the other robot stands still. Without a word it would seem that the game has stopped. */
import type { Standstill } from '../../control/bot/types';
import type { SessionStatus } from '../../modes/types';
import { NO_HINT, type Hint } from './hints';

const WORDS: Record<Standstill, string> = {
  'waits for rescue': 'The other robot is stuck. It waits for a rescue.',
  stuck: 'The other robot is stuck.',
  finished: 'The other robot has finished.',
};
/** Nobody has to do anything about a robot that has finished, so its line goes after these seconds. */
export const FINISHED_SECONDS = 6;

type Status = Pick<SessionStatus, 'phase' | 'elapsed' | 'rivalStandstill'>;

/** One for each match: that the other robot has finished is said only once in it. */
export function createRivalLine(): (status: Status) => Hint {
  let finishedAt: number | null = null;
  let isTold = false;
  return ({ phase, elapsed, rivalStandstill: why }) => {
    if (why === 'finished') finishedAt ??= elapsed;
    isTold ||=
      finishedAt !== null && (why !== 'finished' || elapsed - finishedAt >= FINISHED_SECONDS);
    if (phase !== 'running' || !why || (why === 'finished' && isTold)) return NO_HINT;
    return { ...NO_HINT, text: WORDS[why] };
  };
}
