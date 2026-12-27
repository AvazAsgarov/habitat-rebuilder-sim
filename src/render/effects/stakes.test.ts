import { PerspectiveCamera } from 'three';
import { expect, test } from 'vitest';
import type { Vec3 } from '../../shared/math';
import type { StakeMark } from '../marks';
import { overlap, type Size } from './layout';
import { Screen } from './screen';
import { NO_STAKES, placeStakes, type StakeMemory } from './stakes';

const [WIDTH, HEIGHT] = [640, 360];
/** So high above the field that one metre is about as long everywhere. */
const camera = new PerspectiveCamera(20, WIDTH / HEIGHT, 0.05, 45);
camera.position.set(0, 10, 0);
camera.lookAt(0, 0, 0);
camera.updateMatrixWorld();
const screen = new Screen(camera, WIDTH, HEIGHT);
/** The size of one sign in metres on the floor. */
const TALL = 20 / screen.pixels(1, [0, 0, 0]);
const WIDE = 40 / screen.pixels(1, [0, 0, 0]);

const sizeOf = (_: number, count: number): Size => ({
  halfWidth: count > 1 ? 40 : 20,
  halfHeight: 10,
});
const mark = (x: number, z: number, points = -50, change: Partial<StakeMark> = {}): StakeMark => ({
  kind: 'stake',
  at: [x, 0, z],
  points,
  ...change,
});
const place = (
  marks: readonly StakeMark[],
  { robot = null, before = NO_STAKES }: { robot?: Vec3 | null; before?: StakeMemory } = {},
) => placeStakes(marks, screen, sizeOf, robot, [], before);
const textOf = ({ count, points }: { count: number; points: number }) => `${count} x ${points}`;

test('three pieces close to each other get one sign, and it covers none of them', () => {
  const pieces = [0, 0.7 * TALL, 1.4 * TALL].map((z) => mark(0.02 * z, z));
  const { plates } = place(pieces);
  expect(plates.map(textOf)).toEqual(['3 x -50']);
  const { y, halfHeight } = plates[0]!;
  for (const { at } of pieces) expect(y + halfHeight).toBeLessThan(screen.find(at).y);
});

test('signs with room, with other points and of a piece in the hand stay as they are', () => {
  const beside = [mark(0, 0), mark(1.1 * WIDE, 0)];
  expect(place(beside).plates.map(textOf)).toEqual(['1 x -50', '1 x -50']);
  for (const other of [mark(0, 0.5 * TALL, 30), mark(0, 0.5 * TALL, -50, { inHand: true })]) {
    const { plates } = place([mark(0, 0), other]);
    expect(plates.map(({ count }) => count)).toEqual([1, 1]);
    expect(overlap(plates[0]!, plates[1]!)).toBe(false);
  }
});

test('a sign that finds no room near its place is left out, and the nearest to the robot stays', () => {
  const crowd = [30, -20, 100, -50].map((points, i) => mark(0, 0.1 * i * TALL, points));
  const shownFrom = (z: number) =>
    place(crowd, { robot: [0, 0, z] }).plates.map(({ points }) => points);
  expect(shownFrom(-1)).toEqual([30, -20, 100]);
  expect(shownFrom(1)).toEqual([-50, 100, -20]);
  const held = mark(0, 0.1 * TALL, -50, { inHand: true });
  expect(place([...crowd, held], { robot: [0, 0, -1] }).plates[0]).toMatchObject({ points: -50 });
});

test('a place under the boards of the match display gets no sign somewhere else', () => {
  const under = -(HEIGHT / 2 - 30) / screen.pixels(1, [0, 0, 0]);
  expect(screen.find([0, 0, under]).isSeen).toBe(true);
  expect(place([mark(0, under)]).plates).toEqual([]);
});

test('nothing flickers when two places move a little closer and apart again', () => {
  let before = NO_STAKES;
  const texts: string[] = [];
  /** From far apart to close, and back. Every second picture trembles by a pixel or so. */
  for (let i = 0; i <= 400; i++) {
    const apart = Math.abs(200 - i) / 100 + (i % 2) * 0.06;
    const { plates, memory } = place([mark(0, 0), mark(0, apart * TALL)], { before });
    before = memory;
    const text = plates.map(textOf).join();
    if (text !== texts.at(-1)) texts.push(text);
  }
  expect(texts).toEqual(['1 x -50,1 x -50', '2 x -50', '1 x -50,1 x -50']);
});

test('a sign that is left out does not come and go when the picture trembles', () => {
  const countsWith = (tremble: number): number[] => {
    let before = NO_STAKES;
    const seen: number[] = [];
    for (let i = 0; i <= 400; i++) {
      const apart = Math.abs(200 - i) / 100 + (i % 2) * tremble;
      const crowd = [mark(0, 0, 30), mark(0, -0.1 * TALL, -20), mark(0, apart * TALL, 100)];
      const { plates, memory } = place(crowd, { before, robot: [0, 0, -1] });
      before = memory;
      if (plates.length !== seen.at(-1)) seen.push(plates.length);
    }
    return seen;
  };
  expect(countsWith(0)).toContain(2);
  expect(countsWith(0.06)).toEqual(countsWith(0));
});
