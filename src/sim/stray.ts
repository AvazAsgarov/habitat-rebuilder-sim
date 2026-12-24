/** Safety net: a piece that got out of the field is put back at the nearest wall. */
import {
  clamp,
  fromAxisAngle,
  IDENTITY,
  rotate,
  tiltAngle,
  type Quat,
  type Transform,
  type Vec2,
  type Vec3,
} from '../shared/math';
import { BUMPER, CONTAINER, CONTAINER_SPOTS, FIELD_SIZE, type FloorRect } from '../spec/field';
import { CONE, pieceRadius, type PieceKind } from '../spec/pieces';
import { apart, convexHull, inside, nearestSpot, outlineOf, shifted, shrink } from './geometry';

const HALF = FIELD_SIZE / 2;
const FIELD: FloorRect = { minX: -HALF, maxX: HALF, minZ: -HALF, maxZ: HALF };
/** Deeper than any piece can be pressed into the mat. */
const BELOW_MAT = -0.02;
const GAP = 0.005;

/** A cone that leans further than this falls over by itself. */
const TIPS_OVER = Math.atan2(CONE.radius, CONE.centerOfMass);
/** The angle at which a fallen cone lies on its side. */
const LYING = Math.PI / 2 + Math.atan2(CONE.radius - CONE.tipRadius, CONE.height);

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

/** A block lies flat again. A cone that had fallen over stays fallen, with its tip the same way. */
function restingTurn(kind: PieceKind, rotation: Quat): Quat {
  if (kind === 'block' || !(tiltAngle(rotation) > TIPS_OVER)) return IDENTITY;
  const [x, , z] = rotate(rotation, [0, 1, 0]);
  const away = Math.hypot(x, z);
  return fromAxisAngle(away > 0 ? [z / away, 0, -x / away] : [1, 0, 0], LYING);
}

/** Where the piece goes back: on the mat, clear of everything in `obstacles`. */
export function wayBack(
  piece: {
    readonly kind: PieceKind;
    readonly now: Transform;
    /** Points on its surface, in its own frame. */
    readonly points: readonly Vec3[];
  },
  obstacles: readonly (readonly Vec2[])[],
): Transform {
  const { kind, now } = piece;
  const [x, , z] = now.position;
  const rotation = restingTurn(kind, now.rotation);
  const points = piece.points.map((point) => rotate(rotation, point));
  const outline = convexHull(points.map(([px, , pz]): Vec2 => [px, pz]));
  const radius = pieceRadius(kind);
  const edge = HALF - radius - 2 * GAP;
  // A position that is not a number would never come back.
  const from: Vec2 = [clamp(x || 0, -edge, edge), clamp(z || 0, -edge, edge)];
  const area = shrink(FIELD, GAP);
  const spot = nearestSpot(from, (candidate) => {
    const placed = shifted(outline, ...candidate);
    return (
      inside(area, placed) && [...FIXED, ...obstacles].every((other) => apart(placed, other, GAP))
    );
  });
  const [backX, backZ] = spot ?? from;
  const height = 0.001 - Math.min(...points.map(([, y]) => y));
  return { position: [backX, height, backZ], rotation };
}
