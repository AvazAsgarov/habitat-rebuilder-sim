import { expect, test } from 'vitest';
import type { Job } from './jobs';
import {
  costOfLoose,
  lossBy,
  optionsIn,
  priceOf,
  savedBy,
  type Option,
  type Situation,
} from './plan';

const job = (from: number, to: number): Job => ({ place: from, spot: [0, 0], from, to });

/** Ten seconds for every move, two minutes left, and a robot that carries one piece. */
const ALONE: Situation = {
  jobs: [job(0, 1)],
  load: [],
  supply: ['block', 'block', 'block', 'cone', 'cone'],
  loose: 0,
  capacity: 1,
  canTopOut: true,
  timeLeft: 120,
  fetching: 10,
  delivering: 10,
};
const WHOLE: Situation = {
  ...ALONE,
  jobs: [job(0, 1), job(0, 2), job(0, 3)],
  capacity: 3,
  canTopOut: false,
};

const nameOf = (option: Option): string => {
  if (option.do === 'take') return option.kind;
  return option.do === 'set down' ? `${option.job.from} to ${option.job.to}` : option.do;
};
/** What it does when nothing is in the way. */
const show = (situation: Situation): string => {
  const options = optionsIn(situation);
  if (options.length === 0) return 'rest';
  const price = priceOf(options);
  return nameOf(options.reduce((a, b) => (lossBy(b, price) < lossBy(a, price) ? b : a)));
};

test('a stack that needs little is finished before the next one starts', () => {
  const load = ['cone'] as const;
  expect(show({ ...ALONE, jobs: [job(0, 1), job(2, 3)] })).toBe('cone');
  expect(show({ ...ALONE, jobs: [job(2, 3)], load })).toBe('2 to 3');
});

test('a robot that can carry a whole tree does so, until the time is short', () => {
  // A tree is taken from the top down.
  expect(show(WHOLE)).toBe('cone');
  expect(show({ ...WHOLE, timeLeft: 35 })).toBe('block');
});

test('without cones it still stacks blocks', () => {
  expect(show({ ...WHOLE, supply: ['block', 'block'] })).toBe('block');
  expect(show({ ...WHOLE, supply: [] })).toBe('rest');
});

test('a load that is not complete can be set down as it is', () => {
  const options = optionsIn({ ...WHOLE, load: ['block'], jobs: [job(0, 1), job(0, 2)] });
  expect(options.map(nameOf)).toEqual(['0 to 1', 'block']);
});

test('it tries what needs some luck rather than stand still, and then stops', () => {
  expect(show({ ...ALONE, timeLeft: 12 })).toBe('block');
  expect(show({ ...ALONE, timeLeft: 8 })).toBe('rest');
});

test('the more pieces lie loose, the more it is worth to take one away', () => {
  expect(savedBy(1)).toBe(50);
  expect(savedBy(2)).toBeGreaterThan(savedBy(1));
  expect(savedBy(3)).toBeGreaterThan(savedBy(2));
  // The fourth one costs 300 points at once. Once that has happened, one less saves only its own.
  expect(costOfLoose(4)).toBe(350);
  expect(costOfLoose(5)).toBe(50);
  expect(savedBy(4)).toBe(50);
  expect(show({ ...ALONE, loose: 1 })).toBe('tidy');
  expect(show({ ...ALONE, jobs: [job(2, 3)], loose: 1 })).toBe('cone');
  expect(show({ ...ALONE, jobs: [job(2, 3)], loose: 3 })).toBe('tidy');
});

test('a load that fits nowhere goes back into the nursery', () => {
  expect(show({ ...ALONE, jobs: [], load: ['cone'] })).toBe('put back');
  expect(show({ ...ALONE, jobs: [], load: ['cone'], timeLeft: 15 })).toBe('rest');
});

test('at the very end a loose piece just stays in the hand', () => {
  expect(show({ ...ALONE, loose: 1, timeLeft: 11 })).toBe('tidy');
});
