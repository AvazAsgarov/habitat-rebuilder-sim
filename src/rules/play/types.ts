import type { RobotState } from '../../sim/types';
import type { StateView } from '../state-view';
import type { RuleEvent } from '../types';

/**
 * Watches one team's robot for one rule. It is shown every state in order and answers when the
 * penalty counts, so it has to remember when it may count again.
 */
export type PlayRule = (view: StateView, robot: RobotState) => RuleEvent | null;
