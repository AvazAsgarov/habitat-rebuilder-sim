import type { Vec2 } from '../../shared/math';
import type { RobotState } from '../../sim/types';
import { TEAMS, otherTeam, sideOf, type FloorRect, type Team } from '../../spec/field';
import { ruleEvent } from '../event';
import { CROSS_DEEPER, CROSS_TOLERANCE, CROSS_WAY_BACK, ROLLS_ON } from '../limits';
import type { StateView } from '../state-view';
import { grow, overlaps } from '../zones';
import {
  drivesNow,
  movedBy,
  noteDrive,
  opponentOf,
  strayMotion,
  type DriveTimes,
} from './encounter';
import type { PlayRule } from './types';

/** Each team's side, smaller by the tolerance. */
const DEEP = Object.fromEntries(
  TEAMS.map((team) => [team, sideOf(team).map((rect) => grow(rect, -CROSS_TOLERANCE))]),
) as unknown as Record<Team, readonly FloorRect[]>;

interface Memory {
  /** The present crossing has been counted. */
  across: boolean;
  /** Set while the crossing is not this robot's fault: since when it moves freely, and how deep. */
  excused: { readonly since: number; readonly depth: number } | null;
  readonly ownDrive: DriveTimes;
}

/**
 * P-CROSS: the drivetrain is on the opponent's side. Counts again once all of it has left. A robot
 * that the other one moves across is excused, and then has a short time to drive back.
 */
export function crossRule(): PlayRule {
  const memory: Memory = { across: false, excused: null, ownDrive: {} };
  return (view, robot) => {
    // Hands lift the robot now; where they carry it is not a crossing.
    if (robot.rescueIn !== null) return null;
    const { time } = view.state;
    noteDrive(memory.ownDrive, robot, time);
    const opponent = otherTeam(robot.team);
    const zones = memory.across ? sideOf(opponent) : DEEP[opponent];
    const isInside = zones.some((zone) => overlaps(robot.footprint, zone));
    if (!isInside) memory.across = false;

    const depth = robot.position[0] * (robot.team === 'blue' ? 1 : -1);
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
  { excused, ownDrive }: Memory,
  depth: number,
  isInside: boolean,
): Memory['excused'] {
  const { time } = view.state;
  const other = opponentOf(view, robot);
  const isMoving = ([x, z]: Vec2): boolean => x !== 0 || z !== 0;
  if (other && isMoving(movedBy(view, other, robot, ownDrive))) return { since: time, depth };
  if (!excused) return null;
  // Two robots that hook into each other: the other one still holds this one here.
  if (view.robotsTouch && !drivesNow(robot)) return { since: time, depth };
  const free = time - excused.since;
  if (free < ROLLS_ON && isMoving(strayMotion(robot, ownDrive, time))) return { ...excused, depth };
  const drivesOn = depth > excused.depth + CROSS_DEEPER;
  const isOver = free >= (isInside ? CROSS_WAY_BACK : ROLLS_ON);
  return drivesOn || isOver ? null : excused;
}
