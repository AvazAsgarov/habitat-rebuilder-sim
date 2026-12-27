/** Which pieces a robot has: in its closed hand, on its deck, and stacked on those. */
import { getRobot } from '../robots';
import type { RobotState, WorldState } from '../sim/types';
import type { Team } from '../spec/field';
import { pieceHeight } from '../spec/pieces';
import { BETWEEN_FINGERS } from './limits';
import type { StateView } from './state-view';
import { isAbove } from './support';

/** A finger that moves slower than this stands still, m/s. An opening one has 0.1 and more. */
const STILL = 0.02;

/** An arm or a lift that turns slower than this stands still, rad/s. That is 2 cm/s at the hand. */
const CALM = 0.05;

/** The hand is still on its way up or down. A piece that it lets go now falls and lands beside. */
export const isLifting = ({ robotId, joints }: RobotState): boolean =>
  Object.keys(getRobot(robotId).poses.carry.joints).some(
    (id) => Math.abs(joints[id]?.speed ?? 0) > CALM,
  );

/** A piece that moves slower than this lies still, m/s. */
const AT_REST = 0.01;
/** Pieces so close to the middle of the hand, seen from above and in metres, lean on its fingers. */
const AT_HAND = 0.06;

/**
 * The hand has let go, but its fingers or the pieces between them still move. A robot that leaves now
 * takes them along and knocks the tree over. Whatever tells a player to take the hand away waits for
 * this.
 */
export function isOpening({ robots, pieces }: WorldState, team: Team): boolean {
  const robot = robots.find((candidate) => candidate.team === team);
  if (!robot || robot.gripClosed) return false;
  const { robotId, joints, toolPoint } = robot;
  return (
    getRobot(robotId).gripper.joints.some((id) => Math.abs(joints[id]?.speed ?? 0) > STILL) ||
    pieces.some(
      ({ speed, position: [x, , z] }) =>
        speed > AT_REST && Math.hypot(x - toolPoint[0], z - toolPoint[2]) < AT_HAND,
    )
  );
}

/**
 * The hand is closed around this piece. Without the look at its place, a closed hand that nudges a
 * standing piece from outside would hold it too.
 */
function isGripped(view: StateView, robot: RobotState, id: number): boolean {
  if (!robot.gripClosed || !view.inMechanism[robot.team].has(id)) return false;
  const { position, kind } = view.piece(id);
  const [x, y, z] = robot.toolPoint;
  return (
    Math.hypot(position[0] - x, position[2] - z) < BETWEEN_FINGERS &&
    y < position[1] + pieceHeight(kind) / 2
  );
}

/** Standing on the ground or in a container. */
const isPutDown = (view: StateView, id: number): boolean =>
  view.onGround.has(id) || view.floorsUnder(id).length > 0;

/**
 * Pieces that the robot has not let go of. That includes a gripped piece that still stands on
 * something, which is not held yet, or no longer.
 */
export function graspedBy(view: StateView, team: Team): Set<number> {
  const robot = view.state.robots.find((candidate) => candidate.team === team);
  if (!robot) return new Set();
  const touched = [...view.onRobot[team]];
  const grasped = new Set(touched.filter((id) => isGripped(view, robot, id)));

  /** Lies on the robot: nothing else is under it or beside it that could carry it. */
  const liesOnRobot = (id: number): boolean =>
    !isPutDown(view, id) &&
    view.wallsAt(id).length === 0 &&
    view
      .neighbours(id)
      .every((other) => grasped.has(other) || !isAbove(view.piece(id), view.piece(other)));

  for (let before = -1; before !== grasped.size;) {
    before = grasped.size;
    for (const id of touched) if (liesOnRobot(id)) grasped.add(id);
    // A Set also visits what is added during the loop, so this follows whole stacks.
    for (const lower of grasped) {
      for (const upper of view.neighbours(lower)) {
        if (isPutDown(view, upper)) continue;
        if (isAbove(view.piece(upper), view.piece(lower))) grasped.add(upper);
      }
    }
  }
  return grasped;
}

/** So close to its closed place, in metres, a finger has met no piece. */
const SHUT = 0.004;

/**
 * The hand has closed, and nothing is in it. A piece beside it can keep one finger open for as long as
 * the hand is down. Rollers close all the way with a piece above them, so this looks for one, too.
 */
export function isShut(view: StateView, team: Team): boolean {
  const robot = view.state.robots.find((candidate) => candidate.team === team);
  if (!robot?.gripClosed) return false;
  const { joints, closed } = getRobot(robot.robotId).gripper;
  const hasMet = joints.some((id) => {
    const { position = Infinity, speed = 0 } = robot.joints[id] ?? {};
    return position < closed + SHUT && Math.abs(speed) < STILL;
  });
  return hasMet && graspedBy(view, team).size === 0;
}

/** Pieces that the robot carries and that nothing else carries. */
export const heldBy = (view: StateView, team: Team): Set<number> =>
  new Set([...graspedBy(view, team)].filter((id) => !isPutDown(view, id)));
