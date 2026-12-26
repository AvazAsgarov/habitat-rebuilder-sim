/** Why a drill does not count any more. */
import type { RuleEvent } from '../rules/types';
import { isChain } from '../sim/robot/chains';
import type { RobotState } from '../sim/types';
import { wordsFor } from '../spec/rules';

/** Only with breakdowns: a crash is what a drill should teach against. */
export function breakOf({ damage }: RobotState): string | null {
  const part = damage?.broken[0];
  if (!part) return null;
  const what = isChain(part) ? `The ${part.replaceAll('-', ' ')} came off` : 'The hand broke';
  return `${what}: this run does not count.`;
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
  return penalty ? `${wordsFor(penalty).title}: this run does not count.` : null;
}
