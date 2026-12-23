import { expect, test } from 'vitest';
import { advance, stoppingPoint, type Motion } from './profile';

const DT = 1 / 120;
const SPEED = 1.7;
const ACCELERATION = 8.5;

function run(motion: Motion, goal: number, seconds: number): { fastest: number; furthest: number } {
  let fastest = 0;
  let furthest = motion.position;
  for (let i = 0; i < seconds / DT; i++) {
    const before = motion.velocity;
    advance(motion, goal, SPEED, ACCELERATION, DT);
    expect(Math.abs(motion.velocity - before)).toBeLessThanOrEqual(ACCELERATION * DT * 2.0001);
    fastest = Math.max(fastest, Math.abs(motion.velocity));
    furthest = Math.max(furthest, motion.position);
  }
  return { fastest, furthest };
}

test.each([0.0001, 0.004, 0.05, 0.3, 1, 2.5])('moves %d and stops there', (goal) => {
  const motion: Motion = { position: 0, velocity: 0 };
  const { fastest, furthest } = run(motion, goal, 3);
  expect(motion).toEqual({ position: goal, velocity: 0 });
  expect(furthest).toBeLessThanOrEqual(goal + 0.001);
  expect(fastest).toBeLessThanOrEqual(SPEED);
});

test('turns around softly when the goal changes on the way', () => {
  const motion: Motion = { position: 0, velocity: 0 };
  run(motion, 2, 0.5);
  run(motion, -1, 3);
  expect(motion).toEqual({ position: -1, velocity: 0 });
});

test('knows where it would stop', () => {
  const motion: Motion = { position: 0, velocity: SPEED };
  const end = stoppingPoint(motion, ACCELERATION);
  expect(end).toBeCloseTo((SPEED * SPEED) / (2 * ACCELERATION), 6);
  run(motion, end, 1);
  expect(motion.position).toBe(end);
});
