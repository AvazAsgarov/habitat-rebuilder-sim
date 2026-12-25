/** Finds the exact spot where two things touch. */
import { add, length, scale, sub, type Vec3 } from '../../shared/math';
import { distanceTo, pointsOn, type Solid } from './solids';

export interface Touch {
  readonly at: Vec3;
  /** Straight from the second thing to the first: a wall is touched along its surface. */
  readonly across: Vec3;
  /** Metres between the two. Below zero the engine lets one stick in the other by a hair. */
  readonly gap: number;
}

/** Points this much farther away than the nearest one still belong to the same touch, in metres. */
const SAME_TOUCH = 5e-4;
/** Step for the slope of a distance, in metres. */
const STEP = 1e-3;

/** Where the two groups come closest. Null when all of it is farther apart than `within` metres. */
export function nearest(
  ones: readonly Solid[],
  others: readonly Solid[],
  within = Infinity,
): Touch | null {
  const pairs = ones
    .flatMap((one) => others.map((other) => ({ one, other, least: gapOfBalls(one, other) })))
    .filter(({ least }) => least <= within)
    .sort((a, b) => a.least - b.least);
  let best: Touch | null = null;
  for (const { one, other, least } of pairs) {
    if (best && least > best.gap) break;
    const touch = touchOf(one, other);
    if (!best || touch.gap < best.gap) best = touch;
  }
  return best && best.gap <= within ? best : null;
}

const gapOfBalls = (a: Solid, b: Solid): number =>
  length(sub(a.middle, b.middle)) - a.reach - b.reach;

function touchOf(one: Solid, other: Solid): Touch {
  const found = [
    ...pointsOn(one).map((at) => ({ at, gap: distanceTo(other, at), on: other, sign: 1 })),
    ...pointsOn(other).map((at) => ({ at, gap: distanceTo(one, at), on: one, sign: -1 })),
  ];
  const gap = found.reduce((least, point) => Math.min(least, point.gap), Infinity);
  const close = found.filter((point) => point.gap <= gap + SAME_TOUCH);
  const at = scale(
    close.reduce((sum, point) => add(sum, point.at), [0, 0, 0] as Vec3),
    1 / close.length,
  );
  const { on, sign } = close[0]!;
  return { at, across: scale(slopeOf(on, at), sign), gap };
}

/** The way straight off the surface. */
function slopeOf(solid: Solid, [x, y, z]: Vec3): Vec3 {
  const change = (a: Vec3, b: Vec3): number => distanceTo(solid, a) - distanceTo(solid, b);
  const slope: Vec3 = [
    change([x + STEP, y, z], [x - STEP, y, z]),
    change([x, y + STEP, z], [x, y - STEP, z]),
    change([x, y, z + STEP], [x, y, z - STEP]),
  ];
  const size = length(slope);
  return size > 0 ? scale(slope, 1 / size) : [0, 1, 0];
}
