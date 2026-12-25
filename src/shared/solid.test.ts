import { expect, test } from 'vitest';
import { add, dot, length, scale, sub, type Vec3 } from './math';
import { createRandom, type Random } from './random';
import { gapBetween, roundSolid, solidOf, type Round } from './solid';
import { cross } from './transform';

/** Half a tenth of a millimetre would already be too much. */
const DIGITS = 5;

const cube = (x: number, half = 0.5): Vec3[] =>
  [-half, half].flatMap((dx) =>
    [-half, half].flatMap((y) => [-half, half].map((z): Vec3 => [x + dx, y, z])),
  );
const drum = (x: number, radius: number): Round => ({
  bottom: [x, 0, 0],
  top: [x, 1, 0],
  bottomRadius: radius,
  topRadius: radius,
});

test('finds the gap between two flat faces, and that solids touch or overlap', () => {
  expect(gapBetween(solidOf(cube(0)), solidOf(cube(3))).distance).toBeCloseTo(2, DIGITS);
  expect(gapBetween(solidOf(cube(0)), solidOf(cube(1))).distance).toBe(0);
  expect(gapBetween(solidOf(cube(0)), solidOf(cube(0.4))).distance).toBe(0);
  expect(gapBetween(solidOf(cube(0)), solidOf(cube(0, 0.1))).distance).toBe(0);
});

test('two round solids beside each other are as far apart as their circles', () => {
  const { from, to, distance } = gapBetween(roundSolid(drum(0, 0.2)), roundSolid(drum(1, 0.3)));
  expect(distance).toBeCloseTo(0.5, DIGITS);
  expect(from[0]).toBeCloseTo(0.2, 3);
  expect(to[0]).toBeCloseTo(0.7, 3);
});

/** The nearest point of a face to a point: on its plane, or else on one of its edges. */
function ontoFace(corners: readonly Vec3[], point: Vec3): Vec3 {
  const normal = cross(sub(corners[1]!, corners[0]!), sub(corners[2]!, corners[0]!));
  const onPlane = sub(
    point,
    scale(normal, dot(sub(point, corners[0]!), normal) / dot(normal, normal)),
  );
  const edges = corners.map((from, i) => [from, corners[(i + 1) % corners.length]!] as const);
  const isInside = edges.every(
    ([from, to]) => dot(cross(sub(to, from), sub(onPlane, from)), normal) >= 0,
  );
  if (isInside) return onPlane;
  return closest(
    edges.map(([from, to]) => ontoEdge(from, to, point)),
    point,
  );
}

function ontoEdge(from: Vec3, to: Vec3, point: Vec3): Vec3 {
  const line = sub(to, from);
  const share = dot(sub(point, from), line) / dot(line, line);
  return add(from, scale(line, Math.min(1, Math.max(0, share))));
}

const closest = (points: readonly Vec3[], to: Vec3): Vec3 =>
  points.reduce((best, point) => (length(sub(point, to)) < length(sub(best, to)) ? point : best));

/** The nearest point of a round solid, found in the half plane through its axis and the point. */
function ontoRound({ bottom, top, bottomRadius, topRadius }: Round, point: Vec3): Vec3 {
  const height = length(sub(top, bottom));
  const axis = scale(sub(top, bottom), 1 / height);
  const along = dot(sub(point, bottom), axis);
  const aside = sub(sub(point, bottom), scale(axis, along));
  const out = length(aside);
  const inPlane = (r: number, y: number): Vec3 => [r, y, 0];
  // Half of the cut through the solid: middle and rim of the bottom, rim and middle of the top.
  const [r, y] = ontoFace(
    [inPlane(0, 0), inPlane(bottomRadius, 0), inPlane(topRadius, height), inPlane(0, height)],
    inPlane(out, along),
  );
  return add(add(bottom, scale(axis, y)), out > 0 ? scale(aside, r / out) : [0, 0, 0]);
}

/**
 * Another way to the same gap: step from one solid to the nearest point of the other one and back
 * again, until nothing changes. It shares nothing with the way that is tested.
 */
function gapByWalking(
  first: (point: Vec3) => Vec3,
  second: (point: Vec3) => Vec3,
  start: Vec3,
): number {
  let from = first(start);
  let to = second(from);
  for (let i = 0; i < 20_000; i++) {
    from = first(to);
    const next = second(from);
    const moved = length(sub(next, to));
    to = next;
    if (moved < 1e-10) break;
  }
  return length(sub(from, to));
}

const vector = (random: Random, size: number): Vec3 => [
  (2 * random() - 1) * size,
  (2 * random() - 1) * size,
  (2 * random() - 1) * size,
];

function randomRound(random: Random): Round {
  const bottom = vector(random, 0.1);
  const isBlock = random() < 0.5;
  const axis = vector(random, 1);
  const height = isBlock ? 0.0254 : 0.149;
  return {
    bottom,
    top: add(bottom, scale(axis, height / length(axis))),
    bottomRadius: isBlock ? 0.0381 : 0.031,
    topRadius: isBlock ? 0.0381 : 0.005,
  };
}

test('agrees with another way of measuring, for solids that lean in every direction', () => {
  const random = createRandom(3);
  const wall: Vec3[] = [
    [0.12, 0, -0.07],
    [0.12, 0, 0.07],
    [0.145, 0.124, 0.095],
    [0.145, 0.124, -0.095],
  ];
  let apart = 0;
  for (let i = 0; i < 300; i++) {
    const [one, other] = [randomRound(random), randomRound(random)];
    const toWall = gapBetween(roundSolid(one), solidOf(wall));
    const walked = gapByWalking(
      (point) => ontoRound(one, point),
      (point) => ontoFace(wall, point),
      one.bottom,
    );
    expect(toWall.distance).toBeCloseTo(walked, DIGITS);
    const toOther = gapBetween(roundSolid(one), roundSolid(other));
    const walkedOver = gapByWalking(
      (point) => ontoRound(one, point),
      (point) => ontoRound(other, point),
      one.bottom,
    );
    expect(toOther.distance).toBeCloseTo(walkedOver, DIGITS);
    // The two points really lie on the solids and span the gap.
    expect(length(sub(toOther.from, toOther.to))).toBeCloseTo(toOther.distance, DIGITS);
    expect(length(sub(ontoRound(one, toOther.from), toOther.from))).toBeCloseTo(0, DIGITS);
    expect(length(sub(ontoRound(other, toOther.to), toOther.to))).toBeCloseTo(0, DIGITS);
    if (toOther.distance > 0) apart += 1;
  }
  expect(apart).toBeGreaterThan(100);
});
