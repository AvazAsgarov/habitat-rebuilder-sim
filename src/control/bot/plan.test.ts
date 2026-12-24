import { expect, test } from 'vitest';
import type { Job } from './jobs';
import { decide, type Situation } from './plan';

const job = (from: number, to: number): Job => ({ place: from, spot: [0, 0], from, to });

/** Ten seconds for every move, two minutes left, and a robot that carries one piece. */
const ALONE: Situation = {
  jobs: [job(0, 1)],
  load: [],
  supply: ['block', 'block', 'block', 'cone', 'cone'],
  loose: [],
  fallen: 0,
  capacity: 1,
  canTopOut: true,
  timeLeft: 120,
  fetching: 10,
  delivering: 10,
  sweeping: 5,
};
const WHOLE: Situation = {
  ...ALONE,
  jobs: [job(0, 1), job(0, 2), job(0, 3)],
  capacity: 3,
  canTopOut: false,
};

const show = (situation: Situation): string => {
  const plan = decide(situation);
  if (plan.do === 'build') return `${plan.job.from} to ${plan.job.to}`;
  return plan.do === 'clean' ? `clean ${plan.kind}` : plan.do;
};

test('a stack that needs little is finished before the next one starts', () => {
  expect(show({ ...ALONE, jobs: [job(0, 1), job(1, 2), job(2, 3)] })).toBe('2 to 3');
  expect(show({ ...ALONE, jobs: [job(0, 1), job(1, 2)] })).toBe('1 to 2');
  expect(show({ ...WHOLE, jobs: [...WHOLE.jobs, job(1, 3)] })).toBe('1 to 3');
});

test('a robot that can carry a whole tree does so, until the time is short', () => {
  expect(show(WHOLE)).toBe('0 to 3');
  expect(show({ ...WHOLE, timeLeft: 35 })).toBe('0 to 2');
  expect(show({ ...WHOLE, timeLeft: 25 })).toBe('0 to 1');
});

test('without cones it still stacks blocks', () => {
  expect(show({ ...WHOLE, supply: ['block', 'block'] })).toBe('0 to 2');
  expect(show({ ...WHOLE, supply: ['block'] })).toBe('0 to 1');
  expect(show({ ...WHOLE, supply: [] })).toBe('rest');
});

test('it tries what needs some luck rather than stand still, and then stops', () => {
  expect(show({ ...ALONE, timeLeft: 12 })).toBe('0 to 1');
  expect(show({ ...ALONE, timeLeft: 8 })).toBe('rest');
});

test('two loose pieces are cleaned up at once, best into an own tree', () => {
  expect(show({ ...ALONE, loose: ['cone'] })).toBe('0 to 1');
  expect(show({ ...ALONE, loose: ['cone', 'cone'] })).toBe('clean cone');
  expect(show({ ...ALONE, loose: ['block', 'block'] })).toBe('0 to 1');
  expect(show({ ...WHOLE, loose: ['block', 'block'] })).toBe('0 to 3');
});

test('a load that fits nowhere goes back into the nursery', () => {
  expect(show({ ...ALONE, jobs: [], load: ['cone'] })).toBe('put back');
  expect(show({ ...ALONE, jobs: [], load: ['cone'], timeLeft: 15 })).toBe('rest');
});

test('before the end even a single loose piece is taken away, just in time', () => {
  const loose = { ...ALONE, loose: ['cone'] } as const;
  expect(show({ ...loose, timeLeft: 35 })).toBe('0 to 1');
  expect(show({ ...loose, timeLeft: 25 })).toBe('clean cone');
  expect(show({ ...loose, load: ['cone'], jobs: [], loose: [], timeLeft: 15 })).toBe('rest');
});

test('a fallen piece is pushed away from the second loose one on, or just before the end', () => {
  expect(show({ ...ALONE, fallen: 1 })).toBe('0 to 1');
  expect(show({ ...ALONE, fallen: 2 })).toBe('sweep');
  expect(show({ ...ALONE, fallen: 1, loose: ['cone'] })).toBe('sweep');
  expect(show({ ...ALONE, fallen: 1, timeLeft: 24 })).toBe('sweep');
  expect(show({ ...ALONE, fallen: 2, timeLeft: 4 })).toBe('rest');
});

test('with nothing left to build it also pushes a single piece away', () => {
  expect(show({ ...ALONE, jobs: [], fallen: 1 })).toBe('sweep');
});
