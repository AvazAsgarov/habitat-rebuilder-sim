import { expect, test } from 'vitest';
import type { Vec2 } from '../../shared/math';
import { BUMPER, PLAN, rectToWorld } from '../../spec/field';
import { overGround } from './border';
import { borderOf } from './evidence';

const heightAt = (line: ReturnType<typeof overGround>, x: number, z: number): number =>
  line.find((point) => point[0] === x && point[2] === z)![1];

test('the border climbs over the bumper and comes down behind it', () => {
  const line = overGround(borderOf('red'));
  const tops = line.filter(([, y]) => y > BUMPER.height);
  expect(tops).toHaveLength(2);
  for (const [x, , z] of tops) {
    // Behind the tape of the team, which the other robot may touch.
    expect(x).toBe(rectToWorld(PLAN.redTape).maxX);
    expect(Math.abs(z - BUMPER.centerZ)).toBeLessThan(BUMPER.width / 2);
  }
  for (const [x, z] of borderOf('red')) expect(heightAt(line, x, z)).toBeLessThan(0.01);
});

test('a border that does not meet the bumper stays on the floor', () => {
  const [x, near] = [0.2, BUMPER.centerZ + BUMPER.width];
  const line: Vec2[] = [
    [x, near],
    [x, near + 1],
  ];
  expect(overGround(line)).toHaveLength(2);
});
