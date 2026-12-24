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
  let nearest = nearestIn([], inDirection([1, 0, 0]))!;
  for (let round = 0; round < MOST_ROUNDS && nearest.distance >= EXACT; round++) {
    const { value, distance, corners } = nearest;
    const next = inDirection(scale(value, -1));
    // No point of the solids can be nearer than this one says.
    if (distance - dot(value, next.value) / distance < EXACT) break;
    const closer = nearestIn(corners, next);
    if (!closer || closer.distance >= distance) break;
    nearest = closer;
  }
  const { corners, shares, distance } = nearest;
  return {
    from: mix(
      corners.map(({ from }) => from),
      shares,
    ),
    to: mix(
      corners.map(({ to }) => to),
      shares,
    ),
    distance: distance < EXACT ? 0 : distance,
  };
}

const mix = (points: readonly Vec3[], shares: readonly number[]): Vec3 =>
  points.reduce<Vec3>((sum, point, i) => add(sum, scale(point, shares[i]!)), [0, 0, 0]);

interface Nearest {
  readonly value: Vec3;
  readonly distance: number;
  /** The corners it lies between, and how much each of them counts. */
  readonly corners: readonly Difference[];
  readonly shares: readonly number[];
}

/** All ways to leave out some of up to three corners. */
const CHOICES: readonly (readonly number[])[] = Array.from({ length: 8 }, (_, choice) =>
  [0, 1, 2].filter((corner) => (choice >> corner) & 1),
);

/** The point closest to zero in the body between the old corners and a new one, which it needs. */
function nearestIn(old: readonly Difference[], next: Difference): Nearest | null {
  let best: Nearest | null = null;
  for (const choice of CHOICES.slice(0, 2 ** old.length)) {
    const corners = [next, ...choice.map((i) => old[i]!)];
    const values = corners.map(({ value }) => value);
    const shares = sharesOf(values);
    if (!shares) continue;
    const value = mix(values, shares);
    const distance = length(value);
    if (!best || distance < best.distance) best = { value, distance, corners, shares };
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
