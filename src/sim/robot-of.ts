import type { Team } from '../spec/field';
import type { RobotState, WorldState } from './types';

/** The robot of one team, which has to be in this match. */
export function robotOf({ robots }: Pick<WorldState, 'robots'>, team: Team): RobotState {
  const robot = robots.find((one) => one.team === team);
  if (!robot) throw new Error(`There is no robot of the ${team} team`);
  return robot;
}
