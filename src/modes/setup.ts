/** What stands on the field when a match begins, for one robot and for two. */
import { createRandom } from '../shared/random';
import { fillNursery } from '../sim';
import type { RobotStart, WorldSetup } from '../sim/types';
import { otherTeam, startPose, type Facing, type Team } from '../spec/field';
import { isBot, type SetupOptions } from './types';

const atHome = (team: Team, robotId: string, facing?: Facing): RobotStart => ({
  team,
  robotId,
  pose: startPose(team, facing),
});

/** One robot in its Starting Plot and a freshly filled nursery. */
export const soloSetup = ({ seed, robotId, team, facing }: SetupOptions): WorldSetup => ({
  pieces: fillNursery(createRandom(seed)),
  robots: [atHome(team, robotId, facing)],
});

/** The same for two: the player's robot comes first, the opponent's second. */
export function duelSetup(options: SetupOptions): WorldSetup {
  const { opponent } = options;
  if (!opponent) throw new Error('This mode needs an opponent');
  const { pieces, robots } = soloSetup(options);
  const facing = isBot(opponent) ? undefined : opponent.facing;
  return { pieces, robots: [...robots, atHome(otherTeam(options.team), opponent.robotId, facing)] };
}
