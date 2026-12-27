import { expect, test } from 'vitest';
import { headingOf, tiltAngle } from '../shared/math';
import { CONTAINER } from '../spec/field';
import { BLOCK } from '../spec/pieces';
import { POSES, ROBOTS } from './index';
import { LIFT, liftAngle } from './lift';
import {
  jointPositions,
  landingPoint,
  partTransforms,
  posePositions,
  toolPointIn,
  turnsAbout,
} from './placing';

/** The robots with the four-bar lift. */
const lifting = ROBOTS.filter(({ parts }) => parts.some(({ id }) => id === 'lift-upper'));

test('a joint that follows another one adds its movement to its own target', () => {
  const [robot] = lifting;
  expect(jointPositions(robot!, { lift: 0.4 })).toMatchObject({
    lift: 0.4,
    'upper-bar': 0.4,
    level: -0.4,
  });
  expect(jointPositions(robot!, { lift: 0.4, level: 0.1 }).level).toBeCloseTo(-0.3, 9);
});

test.each(lifting)('both bars of $name stay parallel and its hand level in every pose', (robot) => {
  for (const pose of POSES) {
    const places = partTransforms(robot, posePositions(robot, pose));
    const [lower, upper, hand] = ['lift-lower', 'lift-upper', robot.gripper.part].map((id) =>
      places.get(id)!,
    );
    expect(tiltAngle(hand!.rotation), pose).toBeCloseTo(0, 6);
    lower!.rotation.forEach((value, i) => expect(value).toBeCloseTo(upper!.rotation[i]!, 9));
    expect(headingOf(hand!.rotation)).toBeCloseTo(0, 9);
  }
});

test.each(ROBOTS)('$name turns about its grip wheels, wherever they are', (robot) => {
  const front = robot.wheels.find(({ id }) => id === 'wheel-front-left')!.at[0];
  expect(turnsAbout(robot)).toBeCloseTo(front, 9);
  const swapped = robot.wheels.map((wheel) => ({
    ...wheel,
    type: wheel.type === 'grip' ? ('omni' as const) : ('grip' as const),
  }));
  expect(turnsAbout({ ...robot, wheels: swapped })).toBeCloseTo(-front, 9);
});

test('the lift angle puts the lowest point of the hand at the height it was made for', () => {
  const [robot] = lifting;
  for (const height of [0, 0.036, 0.1, 0.2]) {
    const places = partTransforms(robot!, jointPositions(robot!, { lift: liftAngle(height) }));
    expect(places.get(robot!.gripper.part)!.position[1] - LIFT.drop).toBeCloseTo(height, 9);
  }
});

test.each(ROBOTS)('$name reaches down to a piece on the mat and up over a container', (robot) => {
  const height = (pose: (typeof POSES)[number]) => toolPointIn(robot, pose)[1];
  expect(height('pickup-block')).toBeGreaterThan(0);
  expect(height('pickup-block')).toBeLessThan(BLOCK.height);
  expect(height('carry')).toBeGreaterThan(CONTAINER.height);
});

test.each(ROBOTS)('$name lands in front of its frame, on the floor and in the middle', (robot) => {
  const [x, y, z] = landingPoint(robot);
  expect(x).toBeCloseTo(toolPointIn(robot, 'pickup-block')[0], 9);
  expect(x).toBeGreaterThan(0.2);
  expect(y).toBe(0);
  expect(z).toBeCloseTo(0, 9);
});
