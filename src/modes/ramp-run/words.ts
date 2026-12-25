/** Everything the drill says. */
import type { PieceState } from '../../sim/types';

export const TASK = {
  takeOne: 'Take the block.',
  takeAll: 'Take all three pieces.',
  start: 'Drive over the start line.',
  goBack: 'Go back behind the start line.',
  out: 'Over the bumper to the turn line!',
  // A curve needs more room than there is between the wall and the border.
  turnRound: 'Turn round on the spot!',
  back: 'Home over the bumper!',
} as const;

export const UNFINISHED = 'You did not reach the finish line.';
export const CUT = 'You came back before the turn line.';
export const MISSED_FINISH = 'You missed the finish line. It is in the lane.';
export const lost = ({ kind }: PieceState): string => `You lost a ${kind}.`;

/** Standing still longer than this, in seconds, is worth a word. */
const LONG = 0.5;

export const finished = (out: number, back: number, stood: number): string =>
  stood > LONG
    ? `You stood still for ${stood.toFixed(1)} s. Keep rolling.`
    : `${out.toFixed(1)} s to the turn, ${back.toFixed(1)} s back.`;
