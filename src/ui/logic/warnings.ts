/** When the match display changes its look. */
import { MAX_CARRIED, MAX_LOOSE } from '../../spec/rules';

/** The clock stands out for this many seconds before the end. */
export const FINAL_SECONDS = 30;

export const isFinalStretch = (remaining: number | null): boolean =>
  remaining !== null && remaining <= FINAL_SECONDS;

/** calm: room left. full: the next piece breaks the rule. over: the rule is broken. */
export type CounterState = 'calm' | 'full' | 'over';

const counterState = (count: number, limit: number): CounterState =>
  count > limit ? 'over' : count === limit ? 'full' : 'calm';

export const carriedState = (count: number): CounterState => counterState(count, MAX_CARRIED);
export const looseState = (count: number): CounterState => counterState(count, MAX_LOOSE);
