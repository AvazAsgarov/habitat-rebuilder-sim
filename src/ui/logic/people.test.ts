import { expect, test } from 'vitest';
import { DEFAULT_SETTINGS } from '../../progress';
import type { Settings } from '../../progress/types';
import { ROBOTS } from '../../robots';
import { choiceOf, choose, peopleOf, swapJobs, swapSides } from './people';

const [first, second] = ROBOTS;
const settings: Settings = {
  ...DEFAULT_SETTINGS,
  robotId: first!.id,
  level: 'easy',
  pace: 'full',
  camera: 'driver',
  friend: { robotId: second!.id, level: 'hard', pace: null, camera: 'top' },
};

test('each of two friends chooses for the own robot only', () => {
  const left = { ...settings, ...choose(settings, 'left', { level: 'medium' }) };
  expect(left).toMatchObject({ level: 'medium', friend: settings.friend });
  const right = { ...settings, ...choose(settings, 'right', { robotId: first!.id }) };
  expect(right).toMatchObject({
    level: 'easy',
    friend: { ...settings.friend, robotId: first!.id },
  });
});

test('friends who swap sides take all their choices along, and swapping twice changes nothing', () => {
  const swapped = { ...settings, ...swapSides(settings) };
  expect(choiceOf(swapped, 'left')).toEqual(choiceOf(settings, 'right'));
  expect(choiceOf(swapped, 'right')).toEqual(choiceOf(settings, 'left'));
  expect(swapped).toMatchObject({ camera: 'top', friend: { camera: 'driver' } });
  expect({ ...swapped, ...swapSides(swapped) }).toEqual(settings);
});

test('a crew shares robot and help, and swaps only the jobs', () => {
  const crew: Settings = { ...settings, crew: true, driver: 'left' };
  const { left, right } = peopleOf(crew, ROBOTS);
  expect(left).toMatchObject({ owner: 'driver', robot: first, level: 'easy' });
  expect(right).toMatchObject({ owner: 'operator', robot: first, level: 'easy' });
  const swapped = peopleOf({ ...crew, ...swapJobs(crew) }, ROBOTS);
  expect(swapped.left.owner).toBe('operator');
  expect(swapped.right.owner).toBe('driver');
});
