import type { RobotState } from '../../sim/types';
import type { StateView } from '../state-view';
import type { RuleEvent } from '../types';
import type { Encounter } from './encounter';

/**
 * Watches one robot for one kind of penalty. It is shown every state in order, remembers what it
 * needs, and answers when the penalty counts.
 */
export type PlayRule = (
  view: StateView,
  robot: RobotState,
  encounter: Encounter,
) => RuleEvent | null;
