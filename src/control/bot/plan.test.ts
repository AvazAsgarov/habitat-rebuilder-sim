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
  nextComes: 0.4,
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

test('it picks up nothing any more that would still be in its hand at the end', () => {
  const { fetching, delivering } = ALONE;
  const needed = fetching + delivering;
  expect(show({ ...ALONE, timeLeft: needed })).toBe('block');
  expect(show({ ...ALONE, timeLeft: needed - 0.1 })).toBe('rest');
  expect(show({ ...ALONE, loose: 1, timeLeft: needed - 0.1 })).toBe('rest');
});

test('the more pieces lie loose, the more it is worth to take one away', () => {
  const saved = [1, 2, 3].map((loose) => savedBy(loose, 0.4));
  expect(saved[0]).toBeGreaterThan(50);
  expect(saved[1]).toBeGreaterThan(saved[0]!);
  expect(saved[2]).toBeGreaterThan(saved[1]!);
  expect(show({ ...ALONE, loose: 1 })).toBe('tidy');
  expect(show({ ...ALONE, jobs: [job(2, 3)], loose: 1 })).toBe('cone');
  expect(show({ ...ALONE, jobs: [job(2, 3)], loose: 3 })).toBe('tidy');
});

test('the fourth loose piece is by far the worst, and it can come a second time', () => {
  const [third, fourth, fifth] = [3, 4, 5].map((loose) => costOfLoose(loose, 0.4));
  expect(fourth).toBeGreaterThan(third!);
  expect(fourth).toBeGreaterThan(200);
  expect(fifth).toBe(50);
  // With four of them, going back to three only brings the next 300 points closer.
  expect(savedBy(4, 0.4)).toBeLessThan(50);
  expect(savedBy(4, 0.7)).toBeLessThan(savedBy(4, 0.4));
  // A robot that charges again and again makes it more urgent to have few of them.
  expect(savedBy(1, 0.7)).toBeGreaterThan(savedBy(1, 0.4));
});

test('a load that fits nowhere goes back into the nursery', () => {
  expect(show({ ...ALONE, jobs: [], load: ['cone'] })).toBe('put back');
  expect(show({ ...ALONE, jobs: [], load: ['cone'], timeLeft: 5 })).toBe('put back');
});

test('nobody wants to hold a piece when the match ends', () => {
  const holding: Situation = { ...ALONE, load: ['block'] };
  const names = (timeLeft: number) => optionsIn({ ...holding, timeLeft }).map(nameOf);
  // Enough time for a second try, then for one try only, then not even for that.
  expect(names(31)).toEqual(['0 to 1']);
  expect(names(29)).toEqual(['0 to 1', 'put back']);
  expect(show({ ...holding, timeLeft: 29 })).toBe('0 to 1');
  expect(names(9)).toEqual(['put back']);
});

test('a loose piece is only taken when there is time to bring it away', () => {
  const names = (timeLeft: number) => optionsIn({ ...ALONE, loose: 1, timeLeft }).map(nameOf);
  expect(names(20)).toContain('tidy');
  expect(names(19)).not.toContain('tidy');
});
