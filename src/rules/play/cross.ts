import { TEAMS, otherTeam, sideOf, type FloorRect, type Team } from '../../spec/field';
import { ruleEvent } from '../event';
import { CROSS_TOLERANCE } from '../limits';
import { grow, overlaps } from '../zones';
import type { PlayRule } from './types';

/** Each team's side, smaller by the tolerance. */
const DEEP = Object.fromEntries(
  TEAMS.map((team) => [team, sideOf(team).map((rect) => grow(rect, -CROSS_TOLERANCE))]),
) as unknown as Record<Team, readonly FloorRect[]>;

/** P-CROSS: the drivetrain is on the opponent's side. Counts again once all of it has left. */
export function crossRule(): PlayRule {
  let across = false;
  return (view, robot) => {
    // Hands lift the robot now; where they carry it is not a crossing.
    if (robot.rescueIn !== null) return null;
    const opponent = otherTeam(robot.team);
    const was = across;
    across = (was ? sideOf(opponent) : DEEP[opponent]).some((zone) =>
      overlaps(robot.footprint, zone),
    );
    return across && !was ? ruleEvent(view, 'P-CROSS', robot.team, [], robot.position) : null;
  };
}
