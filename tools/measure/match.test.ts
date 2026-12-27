/** Short matches of the automatic player, played like the ones that `npm run measure` counts. */
import { expect, test } from 'vitest';
import { EXPERT, LEARNER } from '../../src/control/autopilot';
import { ROBOTS } from '../../src/robots';
import { MEASURED } from '../../src/robots/measured';
import { playMatch } from './match';

/**
 * Long enough for the first tree of every robot, and too short for a second one. The builder writes a
 * tree down half a second after the referee counts it, so a cut between the two would miss one.
 */
const FIRST_TREE = 39;
const QUICK = { robotId: 'tree-lifter', seed: 1, accuracy: EXPERT, seconds: 26 };

test.each(ROBOTS)('$name builds a tree without a penalty', async ({ id }) => {
  const match = await playMatch({ ...QUICK, robotId: id, seconds: FIRST_TREE });
  expect(match.trees).toBeGreaterThan(0);
  expect(match.penalties).toBe(0);
  expect(match.built).toHaveLength(match.trees);
});

test('it drives for the red team, too', async () => {
  const match = await playMatch({ ...QUICK, team: 'red' });
  expect(match.trees).toBe(1);
  expect(match.penalties).toBe(0);
});

test('the same seed gives the same match, and a learner is slower than an expert', async () => {
  const expert = await playMatch(QUICK);
  expect(await playMatch(QUICK)).toEqual(expert);
  const learner = await playMatch({ ...QUICK, accuracy: LEARNER });
  expect(learner.points).toBeLessThan(expert.points);
});

test('every robot has its measured numbers', () => {
  expect(MEASURED.map(({ robotId }) => robotId)).toEqual(ROBOTS.map(({ id }) => id));
});
