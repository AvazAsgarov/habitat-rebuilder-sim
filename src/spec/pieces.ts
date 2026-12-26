/** Game pieces. Sources: docs/competition/materials.md. */
import { inches } from './units';

export type PieceKind = 'block' | 'cone';

export const BLOCK = {
  radius: inches(3) / 2,
  height: inches(1),
  mass: 0.002,
} as const;

const CONE_SHAPE = {
  radius: inches(2.44) / 2,
  height: inches(5.86),
  /** The tip is rounded. */
  tipRadius: 0.005,
} as const;

/** A cone without its sharp tip, of the same foam everywhere. A sharp one has it at a quarter. */
function heaviestAt({ radius: low, tipRadius: top, height }: typeof CONE_SHAPE): number {
  const slices = low ** 2 + low * top + top ** 2;
  return ((height / 4) * (low ** 2 + 2 * low * top + 3 * top ** 2)) / slices;
}

export const CONE = {
  ...CONE_SHAPE,
  mass: 0.0042,
  /** Centre of mass above the base. It follows from the shape, so nobody types it. */
  centerOfMass: heaviestAt(CONE_SHAPE),
} as const;

export const BLOCK_COUNT = 24;
export const CONE_COUNT = 12;
/** Smallest gap between two pieces when the nursery is filled. */
export const PIECE_START_GAP = 0.02;

export const pieceHeight = (kind: PieceKind): number =>
  kind === 'block' ? BLOCK.height : CONE.height;
export const pieceRadius = (kind: PieceKind): number =>
  kind === 'block' ? BLOCK.radius : CONE.radius;
