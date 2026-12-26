/** What stands where when the last 30 seconds begin, as data, and the world made of it. */
import { fromAxisAngle, fromHeading, multiply } from '../../shared/math';
import type { PieceStart, WorldSetup } from '../../sim/types';
import { CONTAINER, type Team } from '../../spec/field';
import { pieceRadius, type PieceKind } from '../../spec/pieces';
import { stacked, startHolding } from '../start-holding';
import type { SetupOptions } from '../types';
import { inContainer, onFloor, standing, type Place, type Spot } from './field';

/** A stack in a container, from the bottom to the top. */
export interface Stack {
  readonly at: Spot;
  readonly pieces: readonly PieceKind[];
}

export interface LoosePiece {
  readonly kind: PieceKind;
  readonly at: Place;
  /** It lies, and no robot can pick it up any more. Which way its top points, as `turned` below. */
  readonly fallen?: number;
}

export interface Scene {
  /** Their numbers are those of the pieces in the world. */
  readonly loose: readonly LoosePiece[];
  readonly stacks: readonly Stack[];
  readonly robot: {
    readonly at: Place;
    /** Radians from looking at the containers towards the outer wall. */
    readonly turned: number;
    readonly holds?: PieceKind;
  };
}

/** Its top points to where the front of a robot with heading 0 does. */
const LYING = fromAxisAngle([0, 0, 1], -Math.PI / 2);

export function setUp(scene: Scene, { team, robotId }: SetupOptions): WorldSetup {
  const { at, turned, holds } = scene.robot;
  const inHand = startHolding(holds ? [holds] : [], {
    ...{ team, robotId },
    pose: standing(team, at, turned),
  });
  const pieces = [
    ...scene.loose.flatMap((piece) =>
      piece.fallen === undefined
        ? stacked([piece.kind], onFloor(team, piece.at))
        : lying(piece.kind, team, piece.at, piece.fallen),
    ),
    ...scene.stacks.flatMap(({ at, pieces }) =>
      stacked(pieces, inContainer(team, at), CONTAINER.floor),
    ),
    ...inHand.pieces,
  ];
  return { ...inHand, pieces };
}

function lying(kind: PieceKind, team: Team, at: Place, turned: number): PieceStart {
  const { x, z, heading } = standing(team, at, turned);
  return {
    kind,
    position: [x, pieceRadius(kind), z],
    rotation: multiply(fromHeading(heading), LYING),
  };
}
