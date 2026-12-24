import { rotate, type Vec2 } from '../../shared/math';
import type { RobotState } from '../../sim/types';
import { otherTeam, sideOf, type FloorRect, type Team } from '../../spec/field';
import { ruleEvent } from '../event';
import {
  CROSS_DEEPER,
  CROSS_LEFT,
  CROSS_TOLERANCE,
  CROSS_WAY_BACK,
  ROLLS_ON,
  TURNS_ABOUT,
} from '../limits';
import type { StateView } from '../state-view';
import { grow, overlaps } from '../zones';
import {
  drivesNow,
  movedBy,
  noEffort,
  noteDrive,
  opponentOf,
  strayMotion,
  type Effort,
} from './encounter';
import type { PlayRule } from './types';

const sidesGrown = (by: number): Record<Team, readonly FloorRect[]> => ({
  blue: sideOf('blue').map((rect) => grow(rect, by)),
  red: sideOf('red').map((rect) => grow(rect, by)),
});
/** A robot crosses when it is this far in, and has left only when it is clear of the line. */
const DEEP = sidesGrown(-CROSS_TOLERANCE);
const NEAR = sidesGrown(CROSS_LEFT);

interface Memory {
  /** The present crossing has been counted. */
  across: boolean;
  /** Set while the crossing is not this robot's fault: since when it moves freely, and how deep. */
  excused: { readonly since: number; readonly depth: number } | null;
  readonly ownEffort: Effort;
  readonly theirEffort: Effort;
}

/**
 * P-CROSS: the drivetrain is on the opponent's side. Counts again once all of it has left. A robot
 * that the other one moves across is excused, and then has a short time to drive back.
 */
export function crossRule(): PlayRule {
  const memory: Memory = {
    across: false,
    excused: null,
    ownEffort: noEffort(),
    theirEffort: noEffort(),
  };
  return (view, robot) => {
    // Hands lift the robot now; where they carry it is not a crossing.
    if (robot.rescueIn !== null) return null;
    const { time } = view.state;
    noteDrive(memory.ownEffort, robot, time);
    const other = opponentOf(view, robot);
    if (other) noteDrive(memory.theirEffort, other, time);
    const opponent = otherTeam(robot.team);
    const zones = (memory.across ? NEAR : DEEP)[opponent];
    const isInside = zones.some((zone) => overlaps(robot.footprint, zone));
    if (!isInside) memory.across = false;

    // The front axle stays where it is when the robot turns round to drive home.
    const axle = robot.position[0] + rotate(robot.rotation, [TURNS_ABOUT, 0, 0])[0];
    const depth = axle * (robot.team === 'blue' ? 1 : -1);
    memory.excused = excuse(view, robot, memory, depth, isInside);
    if (memory.excused || !isInside || memory.across) return null;
    memory.across = true;
    return ruleEvent(view, 'P-CROSS', robot.team, [], robot.position);
  };
}

/** Whether the robot is excused after this moment, given that it was or was not before. */
function excuse(
  view: StateView,
  robot: RobotState,
  { excused, ownEffort, theirEffort }: Memory,
  depth: number,
  isInside: boolean,
): Memory['excused'] {
  const { time } = view.state;
  const isMoving = ([x, z]: Vec2): boolean => x !== 0 || z !== 0;
  if (isMoving(movedBy(view, theirEffort, robot, ownEffort))) return { since: time, depth };
  if (!excused) return null;
  // Two robots that hook into each other: the other one still holds this one here.
  if (view.robotsTouch && !drivesNow(robot)) return { since: time, depth };
  const free = time - excused.since;
  if (free < ROLLS_ON && isMoving(strayMotion(robot, ownEffort))) return { ...excused, depth };
  const drivesOn = depth > excused.depth + CROSS_DEEPER;
  const isOver = free >= (isInside ? CROSS_WAY_BACK : ROLLS_ON);
  return drivesOn || isOver ? null : excused;
}
