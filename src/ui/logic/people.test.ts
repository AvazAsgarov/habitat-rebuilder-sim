import { expect, test } from 'vitest';
import { DEFAULT_SETTINGS, friendOn } from '../../progress';
import type { Settings } from '../../progress/types';
import { ROBOTS } from '../../robots';
import { choiceOf, choose, peopleOf, swapJobs, swapSides, unlike } from './people';

const [first, second] = ROBOTS;
const FRIEND = friendOn(DEFAULT_SETTINGS, 'right');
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

test('a page for two that nobody has used gives both the same, whatever the first plays with', () => {
  const alone: Settings = {
    ...DEFAULT_SETTINGS,
    robotId: second!.id,
    level: 'medium',
    pace: 'full',
  };
  expect(choiceOf(alone, 'right')).toEqual(choiceOf(alone, 'left'));
  expect(choiceOf(alone, 'right')).toMatchObject({ level: 'medium', pace: 'full' });
  expect([unlike(alone, 'left'), unlike(alone, 'right')]).toEqual([null, null]);
});

test('whoever changes one side sees on both what is not the same', () => {
  const alone: Settings = { ...DEFAULT_SETTINGS, pace: 'full' };
  const changed = (side: 'left' | 'right', part: Parameters<typeof choose>[2]) => {
    const now = { ...alone, ...choose(alone, side, part) };
    return [unlike(now, 'left'), unlike(now, 'right')];
  };
  expect(changed('left', { pace: 'calm' })).toEqual(['has Calm speed', 'has Full speed']);
  expect(changed('right', { level: 'hard' })).toEqual(['has Easy help', 'has Hard help']);
  expect(changed('right', { level: 'hard', pace: 'normal' })).toEqual([
    'has Full speed and Easy help',
    'has Normal speed and Hard help',
  ]);
  // Two robots that are not the same can be seen.
  expect(changed('left', { robotId: second!.id })).toEqual([null, null]);
  // As long as nobody has chosen a speed it follows the help, so then both differ.
  const gentle = { ...DEFAULT_SETTINGS, ...choose(DEFAULT_SETTINGS, 'left', { level: 'medium' }) };
  expect(unlike(gentle, 'left')).toBe('has Normal speed and Medium help');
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
