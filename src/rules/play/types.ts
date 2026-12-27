/** What a rule for a penalty during play is made of. */
import type { RobotState } from '../../sim/types';
import type { StateView } from '../state-view';
import type { RuleEvent } from '../types';
import type { Encounter } from './encounter';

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
   * Is shown every state in order, writes into its memory, and answers when the penalty counts.
   * What the two robots do to each other is known already and is the same for all rules.
   */
  readonly watch: (
    view: StateView,
    robot: RobotState,
    memory: Memory,
    encounter: Encounter,
  ) => RuleEvent | null;
}
