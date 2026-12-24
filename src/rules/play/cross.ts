import { TEAMS, otherTeam, sideOf, type FloorRect, type Team } from '../../spec/field';
import { ruleEvent } from '../event';
import { CROSS_TOLERANCE, PUSH_LASTS } from '../limits';
import { grow, overlaps } from '../zones';
import { opponentOf, pushSpeed } from './encounter';
import type { PlayRule } from './types';

/** Each team's side, smaller by the tolerance. */
const DEEP = Object.fromEntries(
  TEAMS.map((team) => [team, sideOf(team).map((rect) => grow(rect, -CROSS_TOLERANCE))]),
) as unknown as Record<Team, readonly FloorRect[]>;

/**
 * P-CROSS: the drivetrain is on the opponent's side. Counts again once all of it has left. A robot
 * that the other one pushes across is not charged.
 */
export function crossRule(): PlayRule {
  let across = false;
  let isPushed = false;
  let lastPush = -Infinity;
  return (view, robot) => {
    // Hands lift the robot now; where they carry it is not a crossing.
    if (robot.rescueIn !== null) return null;
    const opponent = otherTeam(robot.team);
    const was = across;
    across = (was ? sideOf(opponent) : DEEP[opponent]).some((zone) =>
      overlaps(robot.footprint, zone),
    );
    const other = opponentOf(view, robot);
    if (other && pushSpeed(view, other, robot) > 0) isPushed = true;
    else if (other && pushSpeed(view, robot, other) > 0) isPushed = false;
    // Two robots that hook into each other creep on, too slowly to call every step a push.
    if (isPushed && view.robotsTouch) lastPush = view.state.time;
    if (view.state.time - lastPush >= PUSH_LASTS) isPushed = false;
    if (isPushed) return null;
    return across && !was ? ruleEvent(view, 'P-CROSS', robot.team, [], robot.position) : null;
  };
}
