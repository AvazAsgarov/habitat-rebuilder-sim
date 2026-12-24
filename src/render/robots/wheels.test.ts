import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { ROBOTS } from '../../robots/index';
import { WHEEL } from '../../spec/kit';
import { Sculpt } from '../shade/sculpt';
import { robotBuilder } from './index';
import { buildPlain } from './plain';
import { gripWheel, omniWheel } from './wheels';

const TOLERANCE = 0.0005;

const points = (shape: BufferGeometry): [x: number, y: number, z: number][] => {
  const at = shape.getAttribute('position');
  return Array.from({ length: at.count }, (_, i) => [at.getX(i), at.getY(i), at.getZ(i)]);
};

const draw = (wheel: typeof omniWheel, width: number): BufferGeometry => {
  const s = new Sculpt();
  wheel(s, WHEEL.radius, width);
  return s.build();
};

/** Parts of the outline, in degrees, where nothing reaches the full radius of the wheel. */
const gaps = (shape: BufferGeometry): { from: number; size: number }[] => {
  const touching = points(shape)
    .filter(([x, y]) => Math.hypot(x, y) > WHEEL.radius - 0.001)
    .map(([x, y]) => ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360)
    .sort((a, b) => a - b);
  return touching
    .map((from, i) => ({ from, size: (touching[i + 1] ?? touching[0]! + 360) - from }))
    .filter(({ size }) => size > 10);
};

describe('wheels', () => {
  const looks = ROBOTS.flatMap((robot) => [
    [robot.id, robot, robotBuilder(robot.id)] as const,
    [`${robot.id} without its own look`, robot, buildPlain] as const,
  ]);

  it.each(looks)('of %s fill their radius and stay within their width', (_, robot, build) => {
    const look = build(robot, 'blue');
    for (const { id, radius, width } of robot.wheels) {
      const corners = points(look.wheels[id]!());
      const reach = Math.max(...corners.map(([x, y]) => Math.hypot(x, y)));
      expect(Math.abs(reach - radius), id).toBeLessThan(TOLERANCE);
      expect(Math.max(...corners.map(([, , z]) => Math.abs(z))), id).toBeLessThan(
        width / 2 + TOLERANCE,
      );
    }
  });

  it.each(looks)('of %s look different when their types differ', (_, robot, build) => {
    const look = build(robot, 'blue');
    const shapes = (type: string): Set<string> =>
      new Set(
        robot.wheels
          .filter((wheel) => wheel.type === type)
          .map(({ id }) => JSON.stringify(points(look.wheels[id]!()))),
      );
    const omni = shapes('omni');
    for (const shape of shapes('grip')) expect(omni.has(shape)).toBe(false);
  });

  it('are not the same with rollers and with a tyre, even at the same size', () => {
    const omni = draw(omniWheel, WHEEL.omni.width);
    const grip = draw(gripWheel, WHEEL.omni.width);
    expect(points(omni)).not.toEqual(points(grip));
  });

  it('with rollers have nine of them, with equal gaps in between', () => {
    expect(gaps(draw(gripWheel, WHEEL.omni.width))).toEqual([]);
    const found = gaps(draw(omniWheel, WHEEL.omni.width));
    expect(found.length).toBe(9);
    found.forEach(({ from, size }, i) => {
      expect(size).toBeCloseTo(found[0]!.size, 1);
      expect(from - found[0]!.from).toBeCloseTo((i * 360) / 9, 1);
    });
    // A gap is shorter than a roller, and the wheel stands on a roller, not on a gap.
    expect(found[0]!.size).toBeLessThan(20);
    expect(found.some(({ from, size }) => from < 270 && from + size > 270)).toBe(false);
  });

  it('with rollers stay cheap to draw', () => {
    expect(draw(omniWheel, WHEEL.omni.width).getIndex()!.count / 3).toBeLessThan(6000);
  });
});
