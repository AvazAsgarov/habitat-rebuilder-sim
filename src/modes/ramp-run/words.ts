/** Everything the drill says. */
import type { PieceState } from '../../sim/types';

export const TASK = {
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

/** Standing still or creeping longer than this, in seconds, is worth a word. */
const LONG = 0.5;

/** `crept`: seconds of driving slowly on the bumper with the first wheels already over it. */
export function finished(out: number, back: number, stood: number, crept: number): string {
  if (stood > LONG) return `You stood still for ${stood.toFixed(1)} s. Keep rolling.`;
  if (crept > LONG) return 'Speed up as soon as the first wheels are over the bumper.';
  return `${out.toFixed(1)} s to the turn, ${back.toFixed(1)} s back.`;
}
