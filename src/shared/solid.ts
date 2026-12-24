/**
 * The exact gap between two solids without dents, found with the method of Gilbert, Johnson and
 * Keerthi: it only asks a solid for its farthest point in a direction.
 */
import { add, dot, length, scale, sub, type Vec3 } from './math';

export interface Solid {
  /** The point that lies farthest in a direction. */
  farthest(direction: Vec3): Vec3;
}

export interface Gap {
  /** The two points that are closest to each other, on the first and on the second solid. */
  readonly from: Vec3;
  readonly to: Vec3;
  /** 0 when the solids touch or overlap. */
  readonly distance: number;
}

/** A round solid around an axis: a cylinder, or a cone with a cut-off tip. */
export interface Round {
  readonly bottom: Vec3;
  readonly top: Vec3;
  readonly bottomRadius: number;
  readonly topRadius: number;
}

/** The solid between some corners. All corners in one plane make a flat face. */
export const solidOf = (corners: readonly Vec3[]): Solid => ({
  farthest: (direction) => farthestOf(corners, direction),
});

export function roundSolid({ bottom, top, bottomRadius, topRadius }: Round): Solid {
  const line = sub(top, bottom);
  const axis = scale(line, 1 / length(line));
  return {
    farthest(direction) {
      const outwards = sub(direction, scale(axis, dot(direction, axis)));
      const size = length(outwards);
      // Straight along the axis the whole end is equally far: its middle will do.
      const rim = size < 1e-12 ? 0 : 1 / size;
      const ends = [
        add(bottom, scale(outwards, rim * bottomRadius)),
        add(top, scale(outwards, rim * topRadius)),
      ];
      return farthestOf(ends, direction);
    },
  };
}

function farthestOf(points: readonly Vec3[], direction: Vec3): Vec3 {
  let best = points[0]!;
  for (const point of points) if (dot(point, direction) > dot(best, direction)) best = point;
  return best;
}

/** A thousandth of a millimetre, in metres. */
const EXACT = 1e-6;
/** Round solids need about twenty rounds. */
const MOST_ROUNDS = 100;

/** A point of the first solid minus a point of the second one. */
interface Difference {
  readonly value: Vec3;
  readonly from: Vec3;
  readonly to: Vec3;
}

export function gapBetween(first: Solid, second: Solid): Gap {
  const inDirection = (direction: Vec3): Difference => {
    const from = first.farthest(direction);
    const to = second.farthest(scale(direction, -1));
    return { value: sub(from, to), from, to };
  };
  let corners: readonly Difference[] = [inDirection([1, 0, 0])];
  let nearest: Difference = corners[0]!;
  for (let round = 0; round < MOST_ROUNDS; round++) {
    const distance = length(nearest.value);
    if (distance < EXACT) break;
    const next = inDirection(scale(nearest.value, -1));
    // No point of the solids can be nearer than this one says.
    if (distance - dot(nearest.value, next.value) / distance < EXACT) break;
    const closer = nearestIn([...corners, next]);
    if (length(closer.nearest.value) >= distance) break;
    ({ nearest, corners } = closer);
  }
  const { from, to, value } = nearest;
  const distance = length(value);
  return { from, to, distance: distance < EXACT ? 0 : distance };
}

/** The subsets of up to four corners: points, edges, triangles and the whole body. */
const SUBSETS: readonly (readonly number[])[] = Array.from({ length: 15 }, (_, i) =>
  [0, 1, 2, 3].filter((corner) => ((i + 1) >> corner) & 1),
);

/** The point closest to zero in the body between up to four corners, and the corners it needs. */
function nearestIn(corners: readonly Difference[]): {
  readonly nearest: Difference;
  readonly corners: readonly Difference[];
} {
  let best = { nearest: corners[0]!, corners: corners.slice(0, 1) };
  let least = Infinity;
  for (const subset of SUBSETS) {
    if (subset.at(-1)! >= corners.length) continue;
    const used = subset.map((i) => corners[i]!);
    const shares = sharesOf(used.map(({ value }) => value));
    if (!shares) continue;
    const mix = (pick: (corner: Difference) => Vec3): Vec3 =>
      used.reduce<Vec3>((sum, corner, i) => add(sum, scale(pick(corner), shares[i]!)), [0, 0, 0]);
    const nearest = {
      value: mix(({ value }) => value),
      from: mix(({ from }) => from),
      to: mix(({ to }) => to),
    };
    const distance = length(nearest.value);
    if (distance < least) {
      least = distance;
      best = { nearest, corners: used };
    }
  }
  return best;
}

/**
 * How much each corner counts in the point of their point, line, plane or space that is closest to
 * zero. Null when this point lies outside the corners.
 */
function sharesOf([origin, ...others]: readonly Vec3[]): readonly number[] | null {
  const edges = others.map((corner) => sub(corner, origin!));
  const rows = edges.map((edge) => [
    ...edges.map((other) => dot(edge, other)),
    -dot(edge, origin!),
  ]);
  const rest = solve(rows);
  if (!rest) return null;
  const shares = [1 - rest.reduce((sum, share) => sum + share, 0), ...rest];
  return shares.every((share) => share >= 0) ? shares : null;
}

/** Solves up to three linear equations, each given as its factors and its right side. */
function solve(equations: readonly (readonly number[])[]): number[] | null {
  const rows = equations.map((row) => [...row]);
  const count = rows.length;
  for (let i = 0; i < count; i++) {
    const pivot = rows.reduce(
      (best, row, at) => (at >= i && Math.abs(row[i]!) > Math.abs(rows[best]![i]!) ? at : best),
      i,
    );
    [rows[i], rows[pivot]] = [rows[pivot]!, rows[i]!];
    const lead = rows[i]!;
    // Corners in one line or plane: a smaller subset has the same answer.
    if (Math.abs(lead[i]!) < 1e-18) return null;
    for (const row of rows) {
      if (row === lead) continue;
      const factor = row[i]! / lead[i]!;
      for (let column = i; column <= count; column++) row[column]! -= factor * lead[column]!;
    }
  }
  return rows.map((row, i) => row[count]! / row[i]!);
}
