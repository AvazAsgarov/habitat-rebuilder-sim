/** Where the pieces in the hand will stand when the hand goes down from here. */
import { firstPose, tripsOf } from '../../control/autopilot/trips';
import { toolPointIn } from '../../robots/placing';
import type { ReadyPose, RobotDefinition } from '../../robots/types';
import { isAbove } from '../../rules/support';
import { add, clamp, dot, rotate, sub, type Vec3 } from '../../shared/math';
import type { PieceState, RobotState } from '../../sim/types';
import { CONTAINER } from '../../spec/field';
import { pieceHeight } from '../../spec/pieces';

/** The last bit of the way down goes straight, in metres. */
const STRAIGHT_DOWN = 0.015;

export interface Landing {
  /** The load, moved to where it will stand: on the container's floor or on what stands there. */
  readonly pieces: PieceState[];
  /** How far the hand still has to go down, in metres. */
  readonly way: number;
}

const baseOf = (piece: PieceState): number => piece.position[1] - pieceHeight(piece.kind) / 2;

export class Hover {
  /** Where the hand sets down each load, in the robot frame, and how many pieces stand there then. */
  private readonly places: readonly { upTo: number; pose: ReadyPose; hand: Vec3 }[];

  constructor(robot: RobotDefinition) {
    let upTo = 0;
    this.places = tripsOf(robot).map(({ takes, place }) => {
      const pose = firstPose(place.press);
      return { upTo: (upTo += takes.length), pose, hand: toolPointIn(robot, pose) };
    });
  }

  /** The ready position that sets down the next load, after so many placed pieces. */
  poseAfter(placed: number): ReadyPose {
    return this.placeAfter(placed).pose;
  }

  landing(state: RobotState, load: readonly PieceState[], placed: readonly PieceState[]): Landing {
    const { hand } = this.placeAfter(placed.length);
    const above = state.toolPoint[1] - hand[1];
    const forward = swing(state, hand[0], clamp(above / STRAIGHT_DOWN, 0, 1));
    const over = load.map((piece) => ({ ...piece, position: add(piece.position, forward) }));
    const lowest = over.reduce((low, piece) => (baseOf(piece) < baseOf(low) ? piece : low));
    const under = placed.filter((piece) => isAbove(lowest, piece));
    const ground = Math.max(
      CONTAINER.floor,
      ...under.map((piece) => baseOf(piece) + pieceHeight(piece.kind)),
    );
    const drop = baseOf(lowest) - ground;
    return {
      pieces: over.map((piece) => ({ ...piece, position: add(piece.position, [0, -drop, 0]) })),
      // Some hands hold their load a little above the floor even when they are down.
      way: Math.max(0, Math.min(above, drop)),
    };
  }

  private placeAfter(placed: number) {
    return this.places.find(({ upTo }) => upTo > placed) ?? this.places.at(-1)!;
  }
}

/**
 * Most hands swing forward or back on their way down. A student who aims with the raised hand has to
 * see the room at the end of this way.
 */
function swing({ rotation, position, toolPoint }: RobotState, reach: number, share: number): Vec3 {
  const ahead = rotate(rotation, [1, 0, 0]);
  const missing = reach - dot(sub(toolPoint, position), ahead);
  return [share * missing * ahead[0], 0, share * missing * ahead[2]];
}
