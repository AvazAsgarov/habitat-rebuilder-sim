import { createRandom } from '../shared/random';
import { fillNursery } from '../sim';
import type { RobotStart, WorldSetup } from '../sim/types';
import { START_POSES, otherTeam, type Team } from '../spec/field';
import type { SetupOptions } from './types';

const atHome = (team: Team, robotId: string): RobotStart => ({
  team,
  robotId,
  pose: START_POSES[team],
});

/** One robot in its Starting Plot and a freshly filled nursery. */
export const soloSetup = ({ seed, robotId, team }: SetupOptions): WorldSetup => ({
  pieces: fillNursery(createRandom(seed)),
  robots: [atHome(team, robotId)],
});

/** The same for two: the player's robot comes first, the opponent's second. */
export function duelSetup(options: SetupOptions): WorldSetup {
  if (!options.opponent) throw new Error('This mode needs an opponent');
  const { pieces, robots } = soloSetup(options);
  return {
    pieces,
    robots: [...robots, atHome(otherTeam(options.team), options.opponent.robotId)],
  };
}
