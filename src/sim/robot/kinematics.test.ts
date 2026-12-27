import { expect, test } from 'vitest';
import { getRobot } from '../../robots';
import { jointPositions, partTransforms, solidsOf, type JointValues } from '../../robots/placing';
import { START_CUBE } from '../../spec/kit';
import { add, rotate } from '../../shared/math';
import { GRAVITY } from '../../spec/units';
import { corners, holdingLoad, inertiaFor } from './kinematics';

const robot = getRobot('class-bot-plus');
const arm = robot.joints.find((joint) => joint.id === 'arm')!;

const placed = (targets: JointValues) => partTransforms(robot, jointPositions(robot, targets));

test('the claw stays level and moves on a circle around the arm pivot', () => {
  const angle = 0.5;
  const claw = placed({ arm: angle }).get('claw')!;
  expect(claw.rotation[3]).toBeCloseTo(1, 6);
  const radius = 0.3;
  expect(claw.position[0]).toBeCloseTo(arm.anchor[0] + radius * Math.cos(angle), 6);
  expect(claw.position[1]).toBeCloseTo(arm.anchor[1] + radius * Math.sin(angle), 6);
});

test('the jaws open to both sides of the claw', () => {
  const parts = placed({ 'jaw-left': 0.04, 'jaw-right': 0.04 });
  expect(parts.get('jaw-left')!.position[2]).toBeCloseTo(-0.04, 6);
  expect(parts.get('jaw-right')!.position[2]).toBeCloseTo(0.04, 6);
});

test('the start pose fits into the 20-inch cube', () => {
  const { joints, open } = robot.poses.start;
  const parts = placed({ ...joints, 'jaw-left': open, 'jaw-right': open });
  const points = robot.parts.flatMap((part) =>
    solidsOf(part).flatMap((collider) =>
      corners(collider).map((corner) => {
        const { position, rotation } = parts.get(part.id)!;
        return add(position, rotate(rotation, corner));
      }),
    ),
  );
  for (const axis of [0, 1, 2] as const) {
    const values = points.map((point) => point[axis]);
    expect(Math.max(...values) - Math.min(...values)).toBeLessThan(START_CUBE);
  }
  expect(Math.max(...points.map((point) => point[1]))).toBeLessThan(START_CUBE);
});

test('the arm motor carries the weight of everything on the arm', () => {
  // By hand: 0.3 kg at 0.15 m and 0.47 kg at 0.3 m.
  const load = GRAVITY * (0.3 * 0.15 + 0.47 * 0.3);
  expect(holdingLoad(robot, arm, {})).toBeCloseTo(load, 1);
  expect(inertiaFor(robot, arm)).toBeGreaterThan(0.45 * 0.3 ** 2);
  expect(inertiaFor(robot, arm)).toBeLessThan(0.07);
});
