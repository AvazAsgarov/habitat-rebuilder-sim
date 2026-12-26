/** Flat geometry seen from above: outlines, gaps between them, and the nearest free spot. */
import type { Vec2 } from '../shared/math';
import type { FloorRect } from '../spec/field';

/** Outline without dents around some points, corner by corner. */
export function convexHull(points: readonly Vec2[]): Vec2[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (ordered: readonly Vec2[]): Vec2[] => {
    const chain: Vec2[] = [];
    for (const point of ordered) {
      while (chain.length > 1 && turnsRight(chain.at(-2)!, chain.at(-1)!, point)) chain.pop();
      chain.push(point);
    }
    return chain.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

const turnsRight = (a: Vec2, b: Vec2, c: Vec2): boolean =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) <= 1e-12;

/** True when two outlines without dents are at least `gap` apart. */
export const apart = (a: readonly Vec2[], b: readonly Vec2[], gap = 0): boolean =>
  separatedBySideOf(a, b, gap) || separatedBySideOf(b, a, gap);

/** Looks for a side of `a` that has all of `b` in front of it. */
function separatedBySideOf(a: readonly Vec2[], b: readonly Vec2[], gap: number): boolean {
  return a.some((from, i) => {
    const to = a[(i + 1) % a.length]!;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (length === 0) return false;
    const out: Vec2 = [(to[1] - from[1]) / length, (from[0] - to[0]) / length];
    return b.every((point) => (point[0] - from[0]) * out[0] + (point[1] - from[1]) * out[1] >= gap);
  });
}

export const shifted = (outline: readonly Vec2[], x: number, z: number): Vec2[] =>
  outline.map((point): Vec2 => [point[0] + x, point[1] + z]);

export const inside = (rect: FloorRect, outline: readonly Vec2[]): boolean =>
  outline.every(([x, z]) => x >= rect.minX && x <= rect.maxX && z >= rect.minZ && z <= rect.maxZ);

export const outlineOf = ({ minX, maxX, minZ, maxZ }: FloorRect): Vec2[] => [
  [minX, minZ],
  [maxX, minZ],
  [maxX, maxZ],
  [minX, maxZ],
];

/** The rectangle made smaller by `margin` on every side. */
export const shrink = (rect: FloorRect, margin: number): FloorRect => ({
  minX: rect.minX + margin,
  maxX: rect.maxX - margin,
  minZ: rect.minZ + margin,
  maxZ: rect.maxZ - margin,
});

const GRID = 0.03;
/** Far enough to reach every spot of the field from any other. */
const FARTHEST = 5;

/** The free spot closest to a point, on a 3 cm grid around it, or null when there is none. */
export function nearestSpot(
  [x, z]: Vec2,
  isFree: (spot: Vec2) => boolean,
  farthest = FARTHEST,
): Vec2 | null {
  let best: Vec2 | null = null;
  let bestDistance = farthest;
  for (let ring = 0; ring * GRID <= bestDistance; ring++) {
    for (const [i, j] of ringCells(ring)) {
      const distance = Math.hypot(i, j) * GRID;
      const spot: Vec2 = [x + i * GRID, z + j * GRID];
      if (distance < bestDistance && isFree(spot)) {
        best = spot;
        bestDistance = distance;
      }
    }
  }
  return best;
}

/** The cells of a square ring around the middle. */
function ringCells(ring: number): Vec2[] {
  if (ring === 0) return [[0, 0]];
  return Array.from({ length: 2 * ring }, (_, i) => i - ring).flatMap((i): Vec2[] => [
    [i, -ring],
    [ring, i],
    [-i, ring],
    [-ring, -i],
  ]);
}
