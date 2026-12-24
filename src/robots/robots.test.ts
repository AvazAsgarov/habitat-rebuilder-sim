import { expect, test } from 'vitest';
import { BUMPER, CONTAINER } from '../spec/field';
import { START_CUBE } from '../spec/kit';
import { BLOCK, CONE } from '../spec/pieces';
import { POSES, ROBOTS } from './index';

test.each(ROBOTS)('$name keeps the kit and rule limits', (robot) => {
  expect(robot.motors).toBeLessThanOrEqual(4);
  expect(robot.servos).toBeLessThanOrEqual(3);
  expect(robot.capacity).toBeLessThanOrEqual(3);
  const mass = [...robot.parts, ...robot.wheels].reduce((sum, part) => sum + part.mass, 0);
  expect(mass).toBeGreaterThan(5);
  expect(mass).toBeLessThan(8);
});

test.each(ROBOTS)('$name refers only to parts and joints that exist', (robot) => {
  const parts = new Set(robot.parts.map((part) => part.id));
  const joints = new Set(robot.joints.map((joint) => joint.id));
  for (const joint of robot.joints) {
    expect(parts).toContain(joint.parent);
    expect(parts).toContain(joint.child);
    if (joint.follows) expect(joints).toContain(joint.follows.joint);
  }
  for (const id of robot.gripper.joints) expect(joints).toContain(id);
  for (const name of POSES) {
    for (const [id, target] of Object.entries(robot.poses[name].joints)) {
      const joint = robot.joints.find((candidate) => candidate.id === id)!;
      expect(target).toBeGreaterThanOrEqual(joint.min);
      expect(target).toBeLessThanOrEqual(joint.max);
    }
  }
});

test.each(ROBOTS)('$name carries nothing between its wheels below the bumper line', (robot) => {
  const frame = robot.parts[0]!;
  for (const { shape, at } of frame.colliders) {
    const half = shape.type === 'box' ? shape.size[1] / 2 : shape.length / 2;
    expect(frame.at[1] + at[1] - half).toBeGreaterThanOrEqual(BUMPER.height);
  }
});

test('the sizes used here are the official ones', () => {
  expect(START_CUBE).toBeCloseTo(0.508, 3);
  expect(BLOCK.radius * 2).toBeCloseTo(0.0762, 4);
  expect(CONE.height).toBeCloseTo(0.1488, 4);
  expect(CONTAINER.topLength).toBeCloseTo(0.292, 3);
});
