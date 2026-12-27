/** Measures the air around a piece in a container. */
import { add, rotate, scale, sub, type Vec3 } from '../../shared/math';
import { gapBetween, roundSolid, solidOf, type Solid } from '../../shared/solid';
import type { PieceState } from '../../sim/types';
import { CONTAINER, CONTAINER_SPOTS, insideHalf } from '../../spec/field';
import { BLOCK, CONE, pieceHeight } from '../../spec/pieces';

/** The walls as the drivers see them. */
export type Side = 'left' | 'right' | 'front' | 'back';

/** The way from a piece to the nearest point of something else. */
export interface Gap {
  readonly to: Side | 'tree';
  /** On the piece. */
  readonly start: Vec3;
  readonly end: Vec3;
  readonly mm: number;
}

type Placed = Pick<PieceState, 'kind' | 'position' | 'rotation'>;

function pieceSolid({ kind, position, rotation }: Placed): Solid {
  const half = scale(rotate(rotation, [0, 1, 0]), pieceHeight(kind) / 2);
  return roundSolid({
    bottom: sub(position, half),
    top: add(position, half),
    bottomRadius: kind === 'block' ? BLOCK.radius : CONE.radius,
    topRadius: kind === 'block' ? BLOCK.radius : CONE.tipRadius,
  });
}

/** Two corners of each wall, going round. */
const CORNERS: Readonly<Record<Side, readonly (readonly [x: 1 | -1, z: 1 | -1])[]>> = {
  left: [
    [-1, -1],
    [-1, 1],
  ],
  right: [
    [1, 1],
    [1, -1],
  ],
  front: [
    [-1, 1],
    [1, 1],
  ],
  back: [
    [1, -1],
    [-1, -1],
  ],
};

/** The inner faces of the four walls. They lean outwards, from the floor of the container to the rim. */
function wallsOf(container: number): readonly (readonly [Side, Solid])[] {
  const { position } = CONTAINER_SPOTS[container]!;
  return Object.entries(CORNERS).map(([side, ends]) => {
    const face = [CONTAINER.floor, CONTAINER.height].flatMap((height) => {
      const { x, z } = insideHalf(height);
      return ends.map(([toX, toZ]) => add(position, [toX * x, height, toZ * z]));
    });
    return [side as Side, solidOf(face)] as const;
  });
}

const WALLS = CONTAINER_SPOTS.map((_, container) => wallsOf(container));

const gapOf = (to: Gap['to'], piece: Solid, other: Solid): Gap => {
  const { from, to: end, distance } = gapBetween(piece, other);
  return { to, start: from, end, mm: 1000 * distance };
};

/** The gap from a piece to each wall of a container. */
export const gapToWalls = (piece: Placed, container: number): Gap[] =>
  WALLS[container]!.map(([side, wall]) => gapOf(side, pieceSolid(piece), wall));

/** The gap between two pieces. */
export const gapToPiece = (piece: Placed, other: Placed): Gap =>
  gapOf('tree', pieceSolid(piece), pieceSolid(other));

/** The smallest of some gaps, or null without any. */
export const tightest = (gaps: readonly Gap[]): Gap | null =>
  gaps.reduce<Gap | null>((best, gap) => (best && best.mm <= gap.mm ? best : gap), null);
