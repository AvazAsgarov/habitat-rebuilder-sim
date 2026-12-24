/** Which pieces a robot has: in its closed hand, on its deck, and stacked on those. */
import type { RobotState } from '../sim/types';
import type { Team } from '../spec/field';
import { pieceHeight } from '../spec/pieces';
import { BETWEEN_FINGERS } from './limits';
import type { StateView } from './state-view';
import { isAbove } from './support';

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

/** Pieces that the robot carries and that nothing else carries. */
export const heldBy = (view: StateView, team: Team): Set<number> =>
  new Set([...graspedBy(view, team)].filter((id) => !isPutDown(view, id)));
