import { rotate } from '../../shared/math';
import type { RobotState } from '../../sim/types';
import { insideRect, otherTeam, type FloorRect } from '../../spec/field';
import { ruleEvent } from '../event';
import { CROSS_BACK, CROSS_DEEPER, CROSS_TOLERANCE, CROSS_WAY_BACK, TURNS_ABOUT } from '../limits';
import { CLOSED, depthIn, grow, overlaps } from '../zones';
import { drives, isIdle, isShoved, isTouched } from './encounter';
import type { PlayRule } from './types';

type Place = 'planting' | 'lane' | 'bumper';

/**
 * Where a robot is on the opponent's side. Behind that tape any part of the drivetrain counts. The
 * bumper begins right behind the nursery, where robots touch its edge all the time, and no tape
 * divides it: there a wheel has to stand on it.
 */
export function placeAcross(
  robot: Pick<RobotState, 'team' | 'footprint' | 'wheels'>,
): Place | null {
  const { team, footprint, wheels } = robot;
  const { planting, lane, bumper } = CLOSED[otherTeam(team)];
  const isOver = (zone: FloorRect) => overlaps(footprint, grow(zone, -CROSS_TOLERANCE));
  if (isOver(planting)) return 'planting';
  if (isOver(lane)) return 'lane';
  return wheels.some(([x, z]) => insideRect(bumper, x, z)) ? 'bumper' : null;
}

type Memory = {
  /** How deep the present crossing went, or null when the next one counts. */
  deepest: number | null;
  /** Since when a robot that was moved across may drive back, and how deep it was then. */
  excused: { readonly since: number; readonly depth: number } | null;
};

/**
 * P-CROSS: the robot is on the opponent's side. Counts again once it has left and has come back by a
 * hand's width. A robot that did not get there by itself has a short time to drive home.
 */
export const crossRule: PlayRule<Memory> = {
  start: () => ({ deepest: null, excused: null }),
  watch(view, robot, memory, encounter) {
    const { time } = view.state;
    const place = placeAcross(robot);
    // The front axle stays where it is when the robot turns round to drive home.
    const [ahead, , aside] = rotate(robot.rotation, [TURNS_ABOUT, 0, 0]);
    const axle = [robot.position[0] + ahead, robot.position[2] + aside] as const;
    const depth = depthIn(otherTeam(robot.team), axle);
    if (!place) {
      memory.excused = null;
      if (memory.deepest !== null && depth <= memory.deepest - CROSS_BACK) memory.deepest = null;
      return null;
    }
    if (memory.deepest !== null) {
      memory.deepest = Math.max(memory.deepest, depth);
      return null;
    }
    // In doubt a robot that is touched gets a chance to show where it wants to go.
    const isMoved = isTouched(encounter) && !(memory.excused && drives(encounter, robot.team));
    if (isMoved || isShoved(encounter, robot.team) || isIdle(encounter, robot.team)) {
      memory.excused = { since: time, depth };
    }
    const { excused } = memory;
    const isOnItsWay =
      excused !== null &&
      time - excused.since < CROSS_WAY_BACK &&
      depth <= excused.depth + CROSS_DEEPER;
    if (isOnItsWay) return null;
    memory.deepest = depth;
    const event = ruleEvent(view, 'P-CROSS', robot.team, [], robot.position);
    if (place === 'planting') return event;
    return { ...event, ...(place === 'bumper' ? { onBumper: true } : { inLane: true }) };
  },
};
