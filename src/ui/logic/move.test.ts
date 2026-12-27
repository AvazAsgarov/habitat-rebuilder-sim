import { expect, test } from 'vitest';
import { ROBOTS } from '../../robots';
import { toolPointIn } from '../../robots/placing';
import type { ReadyPose } from '../../robots/types';
import { CONTAINER_SPOTS } from '../../spec/field';
import { CROSS, driveWith } from './move';
import { robotStatus } from './testing';

test.each(ROBOTS)('$name is sent off with a load only when its hand is up', (robot) => {
  const lineIn = (pose: ReadyPose): string => {
    const [, height] = toolPointIn(robot, pose);
    const { text, keys } = driveWith(CROSS, robotStatus({ toolPoint: [-1, height, 0.9] }), 'easy');
    return [text, ...keys].join(' ');
  };
  expect(lineIn('pickup-block')).toBe('Lift the hand: 3');
  expect(lineIn('pickup-cone')).toBe('Lift the hand: 3');
  expect(lineIn('carry')).toBe(CROSS.text);
});

test('the hand swings down on the bumper, and nobody hears again that it has to go up', () => {
  // The lowest that a loaded hand came in a drive over it, with any robot at any speed: 14.6 cm.
  const swinging = robotStatus({ toolPoint: [-1.3, 0.146, 0.1] });
  expect(driveWith(CROSS, swinging, 'easy')).toBe(CROSS);
});

test('in a container the hand has to go down with its load', () => {
  const [x, , z] = CONTAINER_SPOTS.find(({ team }) => team === 'blue')!.position;
  expect(driveWith(CROSS, robotStatus({ toolPoint: [x, 0.02, z] }), 'easy')).toBe(CROSS);
  // In front of it, it would push the container.
  const before = robotStatus({ toolPoint: [x, 0.02, z + 0.3] });
  expect(driveWith(CROSS, before, 'easy').text).toBe('Lift the hand:');
});
