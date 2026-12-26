import { expect, test } from 'vitest';
import { DEFAULT_SETTINGS } from '../../progress';
import type { Settings } from '../../progress/types';
import { ROBOTS } from '../../robots';
import { choiceOf, choose, peopleOf, swapJobs, swapSides } from './people';

const [first, second] = ROBOTS;
const FRIEND = DEFAULT_SETTINGS.friend;
const settings: Settings = {
  ...DEFAULT_SETTINGS,
  robotId: first!.id,
  level: 'easy',
  pace: 'full',
  camera: 'driver',
  first: { ...FRIEND, robotId: first!.id, pace: 'full' },
  friend: {
    ...FRIEND,
    robotId: second!.id,
    level: 'hard',
    camera: 'top',
    facing: 'nursery',
  },
};

test('each of two friends chooses for the own robot only', () => {
  const left = { ...settings, ...choose(settings, 'left', { level: 'medium' }) };
  expect(left).toMatchObject({ first: { level: 'medium' }, friend: settings.friend });
  const right = { ...settings, ...choose(settings, 'right', { robotId: first!.id }) };
  expect(right).toMatchObject({
    first: settings.first,
    friend: { ...settings.friend, robotId: first!.id },
  });
});

test('friends who swap sides take all their choices along, and swapping twice changes nothing', () => {
  const swapped = { ...settings, ...swapSides(settings) };
  expect(choiceOf(swapped, 'left')).toEqual(choiceOf(settings, 'right'));
  expect(choiceOf(swapped, 'right')).toEqual(choiceOf(settings, 'left'));
  expect(swapped).toMatchObject({
    first: { camera: 'top', facing: 'nursery' },
    friend: { camera: 'driver', facing: 'containers' },
  });
  expect({ ...swapped, ...swapSides(swapped) }).toEqual(settings);
});

test('whoever plays alone afterwards finds the own robot, help, speed, camera and start', () => {
  const alone = ({ robotId, level, pace, camera, facing }: Settings) => ({
    robotId,
    level,
    pace,
    camera,
    facing,
  });
  for (const start of [settings, { ...settings, first: null }]) {
    const swapped = { ...start, ...swapSides(start) };
    const changed = { ...swapped, ...choose(swapped, 'left', { level: 'hard' }) };
    expect(alone(changed)).toEqual(alone(settings));
  }
});

test('a crew shares robot and help, and swaps only the jobs', () => {
  const crew: Settings = { ...settings, crew: true, driver: 'left' };
  const { left, right } = peopleOf(crew, ROBOTS);
  expect(left).toMatchObject({ owner: 'driver', robot: first, level: 'easy' });
  expect(right).toMatchObject({ owner: 'operator', robot: first, level: 'easy' });
  // It plays the matches of one player, so it changes what one player has chosen.
  expect(choose(crew, 'right', { level: 'medium' })).toEqual({ level: 'medium' });
  const swapped = peopleOf({ ...crew, ...swapJobs(crew) }, ROBOTS);
  expect(swapped.left.owner).toBe('operator');
  expect(swapped.right.owner).toBe('driver');
});
