import { expect, test } from 'vitest';
import { SERVO } from '../spec/kit';
import { DRIVE_TRAIN, ROLLER_TRAIN, SERVO_TRAIN } from './gears';
import {
  blowDb,
  FAR_DB,
  KNOCK_FORCE,
  motorBrightness,
  motorDb,
  SIGNAL_DB,
  VOLUME_DB,
} from './levels';
import type { KnockName } from './make/knocks';

const KNOCKS = Object.keys(KNOCK_FORCE) as KnockName[];

test('nothing is louder than the start of a match', () => {
  const { start, ...others } = SIGNAL_DB;
  for (const db of Object.values(others)) expect(db).toBeLessThan(start);
  for (const name of KNOCKS) expect(blowDb(name, 100)!).toBeLessThan(start);
  for (const train of [DRIVE_TRAIN, ROLLER_TRAIN, SERVO_TRAIN]) {
    expect(motorDb(train, 100, 1)! + 7).toBeLessThan(start);
  }
  expect(Math.max(...Object.values(VOLUME_DB))).toBe(0);
});

test('the more often a signal comes, the quieter it is', () => {
  const { end, tree, count, tick } = SIGNAL_DB;
  const often = SIGNAL_DB['block-1'];
  expect([end, tree, often, tick]).toEqual([end, tree, often, tick].sort((a, b) => b - a));
  expect(count).toBeGreaterThan(tick);
  // What the opponent does stays under everything of one's own.
  expect(tree + FAR_DB).toBeLessThan(often);
});

test.each(KNOCKS)('%s: harder is louder, and a soft touch is not heard', (name) => {
  let before = -Infinity;
  for (const speed of [0.3, 0.6, 1.2, 2.4]) {
    const db = blowDb(name, speed) ?? -Infinity;
    expect(db).toBeGreaterThanOrEqual(before);
    before = db;
  }
  expect(blowDb(name, 0.02)).toBeNull();
  expect(blowDb(name, 0)).toBeNull();
  expect(blowDb(name, NaN)).toBeNull();
});

test('a motor is louder and brighter when it is fast or works hard, both ways round', () => {
  const { full } = DRIVE_TRAIN;
  const at = (turns: number, load: number) => motorDb(DRIVE_TRAIN, turns, load)!;
  // An ear notices 3 dB without being told.
  expect(at(full, 0.5)).toBeGreaterThan(at(full / 2, 0.5) + 3);
  expect(at(full, 1)).toBeGreaterThan(at(full, 0) + 3);
  expect(at(-full, 0.5)).toBe(at(full, 0.5));
  const bright = (turns: number, load: number) => motorBrightness(DRIVE_TRAIN, turns, load);
  expect(bright(full, 0)).toBeGreaterThan(bright(full / 3, 0));
  expect(bright(full, 1)).toBeGreaterThan(bright(full, 0));
  expect(motorDb(DRIVE_TRAIN, 0, 1)).toBeNull();
  expect(motorDb(DRIVE_TRAIN, NaN, 1)).toBeNull();
});

test('the tones of the drive follow from its gears', () => {
  const [stage] = DRIVE_TRAIN.meshes;
  // 55 teeth, 76:21 behind them, and the wheel turns 5.3 times a second.
  expect(stage!.teeth * stage!.turns * DRIVE_TRAIN.full).toBeCloseTo(1055, -1);
  expect(SERVO_TRAIN.full).toBeCloseTo(SERVO.speed / 6.283, 2);
});
