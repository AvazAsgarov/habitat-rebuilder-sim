import { rotate } from '../../shared/math';
import { otherTeam, sideOf, type FloorRect, type Team } from '../../spec/field';
import { ruleEvent } from '../event';
import { CROSS_BACK, CROSS_DEEPER, CROSS_TOLERANCE, CROSS_WAY_BACK, TURNS_ABOUT } from '../limits';
import { grow, overlaps } from '../zones';
import { drives, isIdle, isShoved, isTouched } from './encounter';
import type { PlayRule } from './types';

/** A robot crosses when it is this far in. */
const sideInside = (team: Team): readonly FloorRect[] =>
  sideOf(team).map((rect) => grow(rect, -CROSS_TOLERANCE));
const SIDES: Record<Team, readonly FloorRect[]> = {
  blue: sideInside('blue'),
  red: sideInside('red'),
};

interface Memory {
  /** How deep the present crossing went, or null when the next one counts. */
  deepest: number | null;
  /** Since when a robot that was moved across may drive back, and how deep it was then. */
  excused: { readonly since: number; readonly depth: number } | null;
}

/**
 * P-CROSS: the drivetrain is on the opponent's side. Counts again once it has left and has come back
 * by a hand's width. A robot that did not get there by itself has a short time to drive home.
 */
export function crossRule(): PlayRule {
  const memory: Memory = { deepest: null, excused: null };
  return (view, robot, encounter) => {
    const { time } = view.state;
    const isInside = SIDES[otherTeam(robot.team)].some((zone) => overlaps(robot.footprint, zone));
    // The front axle stays where it is when the robot turns round to drive home.
    const axle = robot.position[0] + rotate(robot.rotation, [TURNS_ABOUT, 0, 0])[0];
    const depth = axle * (robot.team === 'blue' ? 1 : -1);
    if (!isInside) {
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
    return ruleEvent(view, 'P-CROSS', robot.team, [], robot.position);
  };
}
