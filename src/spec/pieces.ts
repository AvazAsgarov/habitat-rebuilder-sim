/** Game pieces. Sources: docs/competition/materials.md. */
import { inches } from './units';

export type PieceKind = 'block' | 'cone';

export const BLOCK = {
  radius: inches(3) / 2,
  height: inches(1),
  mass: 0.002,
} as const;

export const CONE = {
  radius: inches(2.44) / 2,
  height: inches(5.86),
  /** The tip is rounded. */
  tipRadius: 0.005,
  mass: 0.0042,
  /** Centre of mass above the base. */
  centerOfMass: 0.0372,
} as const;

export const BLOCK_COUNT = 24;
export const CONE_COUNT = 12;
export const PIECE_COUNT = BLOCK_COUNT + CONE_COUNT;
/** Smallest gap between two pieces when the nursery is filled. */
export const PIECE_START_GAP = 0.02;

export const pieceHeight = (kind: PieceKind): number =>
  kind === 'block' ? BLOCK.height : CONE.height;
export const pieceRadius = (kind: PieceKind): number =>
  kind === 'block' ? BLOCK.radius : CONE.radius;
