/** What stands where when the last 30 seconds begin, as data, and the world made of it. */
import type { Quat, Vec2 } from '../../shared/math';
import type { PieceStart, WorldSetup } from '../../sim/types';
import { CONTAINER } from '../../spec/field';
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
  /** No robot can pick it up any more. */
  readonly fallen?: true;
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

/** A quarter turn about the x axis. */
const LYING: Quat = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];

export function setUp(scene: Scene, { team, robotId }: SetupOptions): WorldSetup {
  const { at, turned, holds } = scene.robot;
  const inHand = startHolding(holds ? [holds] : [], {
    ...{ team, robotId },
    pose: standing(team, at, turned),
  });
  const pieces = [
    ...scene.loose.flatMap(({ kind, at, fallen }) =>
      fallen ? lying(kind, onFloor(team, at)) : stacked([kind], onFloor(team, at)),
    ),
    ...scene.stacks.flatMap(({ at, pieces }) =>
      stacked(pieces, inContainer(team, at), CONTAINER.floor),
    ),
    ...inHand.pieces,
  ];
  return { ...inHand, pieces };
}

const lying = (kind: PieceKind, [x, z]: Vec2): PieceStart => ({
  kind,
  position: [x, pieceRadius(kind), z],
  rotation: LYING,
});
