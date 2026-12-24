/** Where the pieces in the hand will stand when the hand goes down from here. */
import { firstPose, tripsOf } from '../../control/autopilot/trips';
import { toolPointIn } from '../../robots/placing';
import type { RobotDefinition } from '../../robots/types';
import { isAbove } from '../../rules/support';
import { add, clamp, dot, rotate, sub, type Vec3 } from '../../shared/math';
import type { PieceState, RobotState } from '../../sim/types';
import { CONTAINER } from '../../spec/field';
import { pieceHeight } from '../../spec/pieces';

/** The last bit of the way down goes straight, in metres. */
const STRAIGHT_DOWN = 0.015;

const baseOf = (piece: PieceState): number => piece.position[1] - pieceHeight(piece.kind) / 2;

/** Where the hand sets down its next load, in the robot frame, after so many placed pieces. */
function nextPlace(robot: RobotDefinition, placed: number): Vec3 {
  let count = 0;
  const trips = tripsOf(robot);
  const next = trips.find(({ takes }) => (count += takes.length) > placed) ?? trips.at(-1)!;
  return toolPointIn(robot, firstPose(next.place.press));
}

/**
 * Most hands swing forward or back on their way down. A student who aims with the raised hand has to
 * see the room at the end of this way.
 */
function swing(robot: RobotDefinition, state: RobotState, placed: number): Vec3 {
  const ahead = rotate(state.rotation, [1, 0, 0]);
  const [reach, height] = nextPlace(robot, placed);
  const missing = reach - dot(sub(state.toolPoint, state.position), ahead);
  const share = clamp((state.toolPoint[1] - height) / STRAIGHT_DOWN, 0, 1);
  return [share * missing * ahead[0], 0, share * missing * ahead[2]];
}

/** The load, moved to where it will stand: on the container's floor or on what stands there. */
export function whereItLands(
  robot: RobotDefinition,
  state: RobotState,
  load: readonly PieceState[],
  placed: readonly PieceState[],
): PieceState[] {
  const forward = swing(robot, state, placed.length);
  const over = load.map((piece) => ({ ...piece, position: add(piece.position, forward) }));
  const lowest = over.reduce((low, piece) => (baseOf(piece) < baseOf(low) ? piece : low));
  const under = placed.filter((piece) => isAbove(lowest, piece));
  const ground = Math.max(
    CONTAINER.floor,
    ...under.map((piece) => baseOf(piece) + pieceHeight(piece.kind)),
  );
  const down: Vec3 = [0, ground - baseOf(lowest), 0];
  return over.map((piece) => ({ ...piece, position: add(piece.position, down) }));
}
