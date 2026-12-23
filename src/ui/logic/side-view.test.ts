import { expect, test } from 'vitest';
import { ROBOTS } from '../../robots';
import { START_CUBE } from '../../spec/kit';
import { sideView, type Point } from './side-view';

const spread = (points: readonly Point[], axis: 0 | 1): number => {
  const values = points.map((point) => point[axis]);
  return Math.max(...values) - Math.min(...values);
};

test.each(ROBOTS)('$name stands on the floor and fits the cube at the start', (robot) => {
  const { outlines, wheels } = sideView(robot, 'start');
  const points = outlines.flatMap((outline) => outline.points);
  expect(points.every((point) => point.every(Number.isFinite))).toBe(true);
  expect(Math.max(...points.map((point) => point[1]))).toBeLessThanOrEqual(0);
  expect(spread(points, 0)).toBeLessThanOrEqual(START_CUBE * 1000);
  expect(spread(points, 1)).toBeLessThanOrEqual(START_CUBE * 1000);
  for (const wheel of wheels) expect(wheel.y).toBeCloseTo(-wheel.radius);
});

test('the pads reach the height the pose asks for', () => {
  const robot = ROBOTS.find((candidate) => candidate.id === 'class-bot-plus')!;
  const lowest = (pose: 'carry' | 'pickup-block'): number =>
    -Math.max(
      ...sideView(robot, pose)
        .outlines.filter((outline) => outline.role === 'mechanism')
        .flatMap((outline) => outline.points.map((point) => point[1])),
    );
  expect(lowest('carry')).toBeCloseTo(195, 0);
  expect(lowest('pickup-block')).toBeCloseTo(4, 0);
});
