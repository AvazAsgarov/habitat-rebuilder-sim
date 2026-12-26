/** Where the run goes: from the lane beside the nursery straight over the bumper, and home. */
import { tripsOf } from '../../control/autopilot/trips';
import { getRobot } from '../../robots';
import { clamp, wrapAngle, type Vec2 } from '../../shared/math';
import type { WorldSetup } from '../../sim/types';
import {
  FIELD_SIZE,
  PLAN,
  rectToWorld,
  START_POSES,
  type StartPose,
  type Team,
} from '../../spec/field';
import type { PieceKind } from '../../spec/pieces';
import { startHolding } from '../start-holding';
import type { SetupOptions } from '../types';

export interface Line {
  readonly from: Vec2;
  readonly to: Vec2;
}

/** Both lines lie across the lane between the outer wall and the nursery. */
export interface Course {
  /** It is start and finish. */
  readonly start: Line;
  readonly turn: Line;
}

const START_Z = 0.7;
/**
 * Straight behind the bumper, and not on the way along the containers. A driver who sees a line and
 * stops at full speed rolls on for 70 cm. There that led over the border, here it ends before the
 * containers. At this line the whole robot is off the bumper.
 */
const TURN_Z = -0.3;

/** Blue plays on the left side of the field, red on the right. */
export const outwards = (team: Team): 1 | -1 => (team === 'blue' ? -1 : 1);

export function courseOf(team: Team): Course {
  const side = outwards(team);
  const nursery = rectToWorld(PLAN.nursery).maxX;
  const across = (z: number): Line => ({
    from: [(side * FIELD_SIZE) / 2, z],
    to: [side * nursery, z],
  });
  return { start: across(START_Z), turn: across(TURN_Z) };
}

/** Closer to the lane than the middle of the Starting Plot, for room to turn beside the wall. */
const START_X = 1.38;
/** The whole robot begins behind the line, with its hand and everything in it. */
const RUN_UP = 0.4;

export const startPoseOf = (team: Team): StartPose => ({
  ...START_POSES[team],
  x: outwards(team) * START_X,
  z: START_Z + RUN_UP,
});

/** All that a robot carries in one trip, stacked as in a tree: the cone is on top. */
function loadOf(robotId: string): PieceKind[] {
  const kinds = tripsOf(getRobot(robotId))[0]!.takes.map(({ kind }) => kind);
  return [...kinds.filter((kind) => kind === 'block'), ...kinds.filter((kind) => kind === 'cone')];
}

/** Fetching is what the nursery rush trains. Here the full load is in the hand. */
export const rampRunSetup = ({ team, robotId }: SetupOptions): WorldSetup =>
  startHolding(loadOf(robotId), { team, robotId, pose: startPoseOf(team) });

/** Looks at the nursery, for both teams. */
const HOME = -Math.PI / 2;
/** At every robot speed, turning by one radian takes about as long as driving this far, in metres. */
const TURN_AS_WAY = 0.5;
/** Steps that are done at the turn line. */
const TURNED = 2;

/**
 * How much of the present step the robot has behind it, in metres. Half of the way home is a turn on
 * the spot, so turning counts as well as driving. Some turn at the line and others at home, and what
 * they have done can still be compared.
 */
export function wayDone(done: number, { z, heading }: StartPose): number {
  if (done < TURNED) return START_Z - z;
  const driven = clamp(z, TURN_Z, START_Z) - TURN_Z;
  return driven + TURN_AS_WAY * (Math.PI - Math.abs(wrapAngle(heading - HOME)));
}

/**
 * How far along a step from one point to the next one a line is crossed, from 0 to 1. Null when it
 * is not, or when the step passes the line beside one of its ends.
 */
export function crossing({ from, to }: Line, before: Vec2, now: Vec2): number | null {
  const side = ([x, z]: Vec2): number =>
    (to[0] - from[0]) * (z - from[1]) - (to[1] - from[1]) * (x - from[0]);
  const [a, b] = [side(before), side(now)];
  if (a > 0 === b > 0) return null;
  const share = a / (a - b);
  const at = (i: 0 | 1): number => before[i] + share * (now[i] - before[i]);
  const length = (to[0] - from[0]) ** 2 + (to[1] - from[1]) ** 2;
  const along =
    ((at(0) - from[0]) * (to[0] - from[0]) + (at(1) - from[1]) * (to[1] - from[1])) / length;
  return along >= 0 && along <= 1 ? share : null;
}
