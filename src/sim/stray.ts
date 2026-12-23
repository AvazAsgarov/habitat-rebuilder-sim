/** Safety net: a piece that got out of the field is put back at the nearest wall. */
import { clamp, IDENTITY, type Transform, type Vec2, type Vec3 } from '../shared/math';
import { BUMPER, CONTAINER, CONTAINER_SPOTS, FIELD_SIZE, type FloorRect } from '../spec/field';
import { pieceHeight, pieceRadius, type PieceKind } from '../spec/pieces';
import { apart, inside, nearestSpot, outlineOf, shifted, shrink } from './geometry';

const HALF = FIELD_SIZE / 2;
const FIELD: FloorRect = { minX: -HALF, maxX: HALF, minZ: -HALF, maxZ: HALF };
/** Deeper than any piece can be pressed into the mat. */
const BELOW_MAT = -0.02;
const GAP = 0.005;

/** Things a piece must not be dropped onto. */
const FIXED: readonly (readonly Vec2[])[] = [
  outlineOf({
    minX: -HALF,
    maxX: HALF,
    minZ: BUMPER.centerZ - BUMPER.width / 2,
    maxZ: BUMPER.centerZ + BUMPER.width / 2,
  }),
  ...CONTAINER_SPOTS.map(({ position: [x, , z] }) =>
    outlineOf({
      minX: x - CONTAINER.topLength / 2,
      maxX: x + CONTAINER.topLength / 2,
      minZ: z - CONTAINER.topWidth / 2,
      maxZ: z + CONTAINER.topWidth / 2,
    }),
  ),
];

export const isOutside = ([x, y, z]: Vec3): boolean =>
  !(Math.abs(x) <= HALF && Math.abs(z) <= HALF && y >= BELOW_MAT);

/** Where the piece goes back: upright on the mat, clear of everything in `obstacles`. */
export function wayBack(
  kind: PieceKind,
  [x, , z]: Vec3,
  obstacles: readonly (readonly Vec2[])[],
): Transform {
  const radius = pieceRadius(kind);
  const square = outlineOf({ minX: -radius, maxX: radius, minZ: -radius, maxZ: radius });
  const edge = HALF - radius - 2 * GAP;
  // A position that is not a number would never come back.
  const from: Vec2 = [clamp(x || 0, -edge, edge), clamp(z || 0, -edge, edge)];
  const area = shrink(FIELD, GAP);
  const spot = nearestSpot(from, (candidate) => {
    const placed = shifted(square, ...candidate);
    return (
      inside(area, placed) && [...FIXED, ...obstacles].every((other) => apart(placed, other, GAP))
    );
  });
  const [backX, backZ] = spot ?? from;
  return { position: [backX, pieceHeight(kind) / 2 + 0.001, backZ], rotation: IDENTITY };
}
