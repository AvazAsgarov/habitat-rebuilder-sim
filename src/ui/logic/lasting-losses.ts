/**
 * Holds back the news that the player lost points until the loss has lasted. A penalty shows all
 * pending changes at once, so a tree that only trembles may count as lost for a moment.
 */
import { isSameMistake } from '../../modes/clips';
import type { Moment } from '../../modes/types';

/** Seconds of match time. */
const LASTS = 1;

export interface LossWatch {
  add(moment: Moment): void;
  /** The losses that have lasted, or all of them once the robots are off. Each comes once. */
  take(elapsed: number, isOver: boolean): readonly Moment[];
  clear(): void;
}

export function createLossWatch(): LossWatch {
  let waiting: Moment[] = [];
  return {
    add(moment) {
      const back = waiting.findIndex(
        (loss) => isSameMistake(loss, moment) && loss.points === -moment.points,
      );
      if (moment.kind === 'loss') waiting.push(moment);
      else if (moment.kind === 'gain' && back >= 0) waiting.splice(back, 1);
    },
    take(elapsed, isOver) {
      if (waiting.length === 0) return waiting;
      const lasted = ({ time }: Moment): boolean => isOver || elapsed - time >= LASTS;
      const due = waiting.filter(lasted);
      if (due.length > 0) waiting = waiting.filter((moment) => !lasted(moment));
      return due;
    },
    clear() {
      waiting = [];
    },
  };
}
