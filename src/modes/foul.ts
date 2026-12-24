/** Why a run against the clock does not count any more: breaking a rule must never make it faster. */
import type { RuleEvent } from '../rules/types';
import type { RobotState } from '../sim/types';
import { RULES } from '../spec/rules';

/** `events` are the penalties of both teams in this step. Null as long as the run counts. */
export function foulOf(robot: RobotState, events: readonly RuleEvent[]): string | null {
  if (robot.rescueIn !== null) return 'The robot had to be lifted out.';
  const penalty = events.find(({ team }) => team === robot.team);
  return penalty ? `${RULES[penalty.rule].title}: this run does not count.` : null;
}
