import { expect, test } from 'vitest';
import { scene } from '../../rules/testing/scene';
import type { RobotState } from '../../sim/types';
import { BUMPER } from '../../spec/field';
import { BumperWatch } from './bumper';

const DT = 1 / 120;

/** A robot whose footprint reaches 20 cm to both sides of its middle. */
const robotAt = (across: number): RobotState => {
  const z = BUMPER.centerZ + across;
  return {
    ...scene().robot('blue', 60, 100).state().robots[0]!,
    position: [-1, 0, z],
    footprint: [
      [-1.2, z - 0.2],
      [-0.8, z - 0.2],
      [-0.8, z + 0.2],
      [-1.2, z + 0.2],
    ],
    // The program may hold the robot back, so its order does not count.
    drive: { forward: 0, turn: 0 },
  };
};

/** Seconds at which the hint appears while the robot is at `place(second)`. */
function hints(watch: BumperWatch, seconds: number, place: (time: number) => number, wants = true) {
  const times: number[] = [];
  let isShown = false;
  for (let i = 0; i < seconds / DT; i++) {
    const wasShown = isShown;
    isShown = watch.update(robotAt(place(i * DT)), wants, DT);
    if (isShown && !wasShown) times.push(i * DT);
  }
  return times;
}

test('a robot that drives on the bumper for two seconds without getting on gets the hint once', () => {
  const times = hints(new BumperWatch(), 10, () => 0.1);
  expect(times).toHaveLength(1);
  expect(times[0]).toBeCloseTo(2, 1);
});

test('the hint stays until the robot is off the bumper', () => {
  const watch = new BumperWatch();
  hints(watch, 3, () => 0.1);
  expect(watch.update(robotAt(0), true, DT)).toBe(true);
  expect(watch.update(robotAt(-0.3), false, DT)).toBe(true);
  expect(watch.update(robotAt(-0.4), false, DT)).toBe(false);
});

test('the next crossing can bring the hint again', () => {
  const watch = new BumperWatch();
  expect(hints(watch, 3, () => 0.1)).toHaveLength(1);
  expect(hints(watch, 3, () => 0.6)).toHaveLength(0);
  expect(hints(watch, 3, () => 0.1)).toHaveLength(1);
});

test('no hint for a slow crossing, a stop without a key, or driving beside the bumper', () => {
  const slowly = (time: number): number => 0.5 - 0.1 * time;
  expect(hints(new BumperWatch(), 10, slowly)).toEqual([]);
  expect(hints(new BumperWatch(), 10, () => 0.1, false)).toEqual([]);
  expect(hints(new BumperWatch(), 10, () => 0.4)).toEqual([]);
});

test('just under two seconds is not enough', () => {
  const freed = (time: number): number => (time < 1.8 ? 0.1 : 0.1 - (time - 1.8) * 0.5);
  expect(hints(new BumperWatch(), 4, freed)).toEqual([]);
});
