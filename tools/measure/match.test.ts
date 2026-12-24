/** Short matches of the automatic player, played like the ones that `npm run measure` counts. */
import { expect, test } from 'vitest';
import { EXPERT, LEARNER } from '../../src/control/autopilot';
import { ROBOTS } from '../../src/robots';
import { MEASURED } from '../../src/robots/measured';
import { playMatch } from './match';

const SECONDS = 50;

test.each(ROBOTS)('$name builds a tree without a penalty', async ({ id }) => {
  const match = await playMatch({ robotId: id, seed: 1, skill: EXPERT, seconds: SECONDS });
  expect(match.trees).toBeGreaterThan(0);
  expect(match.penalties).toBe(0);
  expect(match.built).toHaveLength(match.trees);
});

test('it drives for the red team, too', async () => {
  const match = await playMatch({
    robotId: 'tree-lifter',
    seed: 1,
    skill: EXPERT,
    team: 'red',
    seconds: SECONDS,
  });
  expect(match.trees).toBeGreaterThan(0);
  expect(match.penalties).toBe(0);
});

test('the same seed gives the same match, and a learner is slower than an expert', async () => {
  const play = (skill: typeof EXPERT) =>
    playMatch({ robotId: 'tree-lifter', seed: 2, skill, seconds: SECONDS });
  const learner = await play(LEARNER);
  expect(await play(LEARNER)).toEqual(learner);
  expect(learner.points).toBeLessThan((await play(EXPERT)).points);
});

test('every robot has its measured numbers', () => {
  expect(MEASURED.map(({ robotId }) => robotId)).toEqual(ROBOTS.map(({ id }) => id));
});
