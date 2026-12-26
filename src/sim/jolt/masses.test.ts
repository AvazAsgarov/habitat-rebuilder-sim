/** How heavy a piece counts, tried without the engine. src/sim/mass.test.ts tries what comes of it. */
import { beforeEach, describe, expect, test } from 'vitest';
import type { Vec3 } from '../../shared/math';
import { PieceMasses, type Holder, type RobotPush } from './masses';

/** kg, like a cone. */
const OWN = 0.004;
/** What a piece counts as under this robot. */
const PRESSED = 0.25;
/** What it counts as with something behind it, and pushed level without that. */
const [HEAVY, LIGHT] = [2, 0.05 * PRESSED];
const RIGHT: Vec3 = [1, 0, 0];
const LEFT: Vec3 = [-1, 0, 0];
const AHEAD: Vec3 = [0, 0, 1];
const DOWN: Vec3 = [0, -1, 0];
const TEAMS = ['blue', 'red'] as const;
/** Pieces, by their numbers. */
const [A, B, C] = [1, 2, 3];

let masses: PieceMasses;
beforeEach(() => {
  masses = new PieceMasses(Array.from({ length: 16 }, () => OWN));
});

const pushed = (way: Vec3, change: Partial<RobotPush> = {}): RobotPush => ({
  ...{ robot: 'blue', way, pressedMass: PRESSED, isPressed: false, isLoose: true },
  ...change,
});
const lean = (piece: number, on: Holder | number, way: Vec3): void =>
  masses.lean({ piece, on, way });

describe('at a robot', () => {
  test('a loose piece on open floor counts little, and nothing in a claw', () => {
    expect(masses.at(A, pushed(RIGHT))).toBeCloseTo(LIGHT, 6);
    expect(masses.at(A, pushed(RIGHT, { isLoose: false }))).toBe(OWN);
  });

  test('under the robot it counts what that part asks for, also in a claw', () => {
    expect(masses.at(A, pushed(DOWN))).toBeCloseTo(PRESSED, 6);
    expect(masses.at(A, pushed(RIGHT, { isLoose: false, isPressed: true }))).toBe(PRESSED);
  });

  test('with a wall behind it, it is heavy at once', () => {
    lean(A, 'fixed', RIGHT);
    expect(masses.at(A, pushed(RIGHT))).toBe(HEAVY);
    expect(masses.at(B, pushed(RIGHT)), 'another piece').toBeCloseTo(LIGHT, 6);
  });

  test.each([
    ['along the wall', [0, 0, 1], LIGHT],
    ['away from the wall', [-1, 0, 0], LIGHT],
    ['a little at the wall', [0.15, 0, Math.sqrt(1 - 0.15 ** 2)], HEAVY / 2],
    ['aslant at the wall', [0.6, 0, 0.8], HEAVY],
  ] as const)('pushed %s it counts for what the wall takes', (_, way, mass) => {
    lean(A, 'fixed', RIGHT);
    expect(masses.at(A, pushed(way))).toBeCloseTo(mass, 6);
  });

  test.each(TEAMS)('the floor does not hold a piece that %s pushes level', (robot) => {
    lean(A, 'floor', [0.8, -0.6, 0]);
    masses.begin([]);
    expect(masses.at(A, pushed(RIGHT, { robot }))).toBeCloseTo(LIGHT, 6);
  });

  test.each(TEAMS)('%s holds a piece against the other robot, not against itself', (robot) => {
    lean(A, robot, RIGHT);
    masses.begin([]);
    const [own, other] = robot === 'blue' ? TEAMS : [...TEAMS].reverse();
    expect(masses.at(A, pushed(RIGHT, { robot: other! }))).toBe(HEAVY);
    expect(masses.at(A, pushed(RIGHT, { robot: own! }))).toBeCloseTo(LIGHT, 6);
  });
});

describe('in a row', () => {
  test.each(['fixed', 'red'] as const)('every piece up to %s is as heavy as the first', (end) => {
    lean(A, B, RIGHT);
    lean(B, C, RIGHT);
    lean(C, end, RIGHT);
    masses.begin([]);
    const mass = masses.at(A, pushed(RIGHT));
    expect(mass).toBe(HEAVY);
    masses.ask(A, mass);
    // The same contacts once more.
    lean(A, B, RIGHT);
    lean(B, C, RIGHT);
    lean(C, end, RIGHT);
    masses.begin([
      [A, B],
      [B, C],
    ]);
    expect([A, B, C].map((piece) => masses.of(piece))).toEqual([HEAVY, HEAVY, HEAVY]);
  });

  test('round a corner nothing is held', () => {
    lean(A, B, RIGHT);
    lean(B, 'fixed', AHEAD);
    masses.begin([]);
    expect(masses.at(A, pushed(RIGHT))).toBeCloseTo(LIGHT, 6);
  });

  test('two pieces that lean on each other hold nothing', () => {
    lean(A, B, RIGHT);
    lean(B, A, LEFT);
    masses.begin([]);
    expect(masses.at(A, pushed(RIGHT))).toBeCloseTo(LIGHT, 6);
  });

  test('a stack down to the floor carries the robot together', () => {
    masses.ask(A, PRESSED);
    lean(A, B, DOWN);
    lean(B, 'floor', DOWN);
    masses.begin([[A, B]]);
    expect(masses.of(B)).toBe(PRESSED);
  });
});

test('a piece that only touches a heavy one counts a tenth of it, and so on', () => {
  masses.ask(A, HEAVY);
  masses.begin([
    [B, A],
    [B, C],
  ]);
  expect(masses.of(B)).toBeCloseTo(HEAVY / 10, 6);
  expect(masses.of(C)).toBeCloseTo(HEAVY / 100, 6);
});

test('in a row that nothing holds the pieces count a tenth as well', () => {
  masses.ask(A, HEAVY);
  lean(A, B, RIGHT);
  masses.begin([[A, B]]);
  expect(masses.of(B)).toBeCloseTo(HEAVY / 10, 6);
});

test('from step to step a piece gets lighter by half at most, until it has its own mass again', () => {
  masses.ask(A, HEAVY);
  masses.begin([]);
  let last = masses.of(A);
  expect(last).toBe(HEAVY);
  let steps = 0;
  for (; last > OWN; steps++) {
    const mass = masses.begin([]).get(A);
    expect(mass).toBeGreaterThanOrEqual(last / 2);
    last = mass!;
  }
  expect(last).toBe(OWN);
  expect(steps).toBe(9);
  expect(masses.begin([]).size, 'nothing left to tell the engine').toBe(0);
});

test('the most that anything asks for counts', () => {
  masses.ask(A, 1);
  masses.ask(A, HEAVY);
  masses.ask(A, 1);
  masses.begin([]);
  expect(masses.of(A)).toBe(HEAVY);
  masses.keep(A);
  masses.begin([]);
  expect(masses.of(A)).toBe(HEAVY);
});

test('a saved moment has the same future, and tells which pieces are light again', () => {
  lean(A, 'fixed', RIGHT);
  const saved = masses.save();
  masses.ask(B, HEAVY);
  masses.begin([]);
  expect(masses.load(saved)).toEqual([B]);
  expect(masses.of(B)).toBe(OWN);
  masses.begin([]);
  expect(masses.at(A, pushed(RIGHT))).toBe(HEAVY);
});
