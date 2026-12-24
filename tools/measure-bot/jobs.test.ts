import { expect, test } from 'vitest';
import { jobsFor, type Choice } from './jobs';

const ALL: Choice = {
  seeds: '1-2',
  robotIds: ['tree-lifter', 'roller-tube'],
  skills: ['rookie', 'champion'],
  foe: 'nobody',
  pairs: false,
  part: '1/1',
};
const keys = (choice: Choice): string[] => jobsFor(choice).map((job) => JSON.stringify(job));

test('every level plays with every robot in every match', () => {
  expect(new Set(keys(ALL)).size).toBe(8);
  expect(jobsFor({ ...ALL, seeds: '4' }).map(({ seed }) => seed)).toEqual([4, 4, 4, 4]);
});

test('pairs are all robots against all robots, both ways', () => {
  const duels = jobsFor({ ...ALL, seeds: '1', skills: ['champion'], foe: 'champion', pairs: true });
  expect(duels.map(({ robotId, foeRobot }) => `${robotId} ${foeRobot}`)).toEqual([
    'tree-lifter tree-lifter',
    'tree-lifter roller-tube',
    'roller-tube tree-lifter',
    'roller-tube roller-tube',
  ]);
});

test('the parts together are everything, and no match is played twice', () => {
  const parts = ['1/3', '2/3', '3/3'].flatMap((part) => keys({ ...ALL, part }));
  expect(parts.sort()).toEqual(keys(ALL).sort());
});

test.each([
  [{ skills: ['champoin'] }, 'Levels are'],
  [{ foe: 'pushs' }, 'Opponents are'],
  [{ robotIds: ['tree-lfter'] }, 'tree-lfter'],
  [{ seeds: '6-1' }, 'no seeds'],
  [{ part: '4/3' }, 'no part'],
  [{ foe: 'rams', pairs: true }, '--pairs needs a bot'],
])('a typing mistake stops it at once: %o', (mistake, message) => {
  expect(() => jobsFor({ ...ALL, ...mistake })).toThrow(message);
});
