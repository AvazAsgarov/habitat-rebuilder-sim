import type { RobotState } from '../../sim/types';
import type { StateView } from '../state-view';
import type { RuleEvent } from '../types';

/** Data that can be copied, sent and written to a file as it is. */
export type Plain =
  null | boolean | number | string | readonly Plain[] | { readonly [key: string]: Plain };

/**
 * One penalty during play. A rule has to remember when it may count again. It keeps nothing itself:
 * everything is in its memory, so that a match can be saved and continued from any moment.
 */
export interface PlayRule<Memory extends Plain> {
  /** What it knows about one robot before the match. */
  readonly start: () => Memory;
  /**
   * Is shown every state in order, writes into the memory, and answers when the penalty counts.
   */
  readonly watch: (view: StateView, robot: RobotState, memory: Memory) => RuleEvent | null;
}
