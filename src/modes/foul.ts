/** Why a drill does not count any more. */
import type { RuleEvent } from '../rules/types';
import type { Breakable, RobotState } from '../sim/types';
import { RULES } from '../spec/rules';

const BROKE: Readonly<Record<Breakable, string>> = {
  'left-chain': 'The left chain came off',
  'right-chain': 'The right chain came off',
  hand: 'The hand broke',
};

/** Only with breakdowns: a crash is what a drill should teach against. */
export function breakOf({ damage }: RobotState): string | null {
  const part = damage?.broken[0];
  return part ? `${BROKE[part]}: this run does not count.` : null;
}

/**
 * For a run against the clock: breaking a rule must never make it faster. `events` are the penalties
 * of both teams in this step. Null as long as the run counts.
 */
export function foulOf(robot: RobotState, events: readonly RuleEvent[]): string | null {
  if (robot.rescueIn !== null) return 'The robot had to be lifted out.';
  const broke = breakOf(robot);
  if (broke) return broke;
  const penalty = events.find(({ team }) => team === robot.team);
  return penalty ? `${RULES[penalty.rule].title}: this run does not count.` : null;
}
