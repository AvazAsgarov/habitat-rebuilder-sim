import { describe, expect, test } from 'vitest';
import { optionsBy, type BuildingPlan } from './building-plan';
import type { Job } from './jobs';
import { lossBy, optionsIn, priceOf, type Option, type Situation } from './plan';

const job = (place: number, from: number, to: number): Job => ({ place, spot: [0, 0], from, to });

/** Ten seconds for every move, and a robot that carries one piece. The first tree has two blocks. */
const ALONE: Situation = {
  jobs: [job(0, 2, 3), job(1, 1, 2), job(2, 0, 1), job(3, 0, 1)],
  load: [],
  supply: ['block', 'block', 'block', 'block', 'cone', 'cone'],
  loose: 0,
  nextComes: 0.4,
  capacity: 1,
  canTopOut: true,
  timeLeft: 120,
  fetching: 10,
  delivering: 10,
};
/** The same for a robot that carries a whole tree and cannot set a cone on two blocks. */
const WHOLE: Situation = {
  ...ALONE,
  jobs: [job(0, 1, 2), job(0, 1, 3), job(1, 0, 1), job(1, 0, 2), job(1, 0, 3)],
  capacity: 3,
  canTopOut: false,
};

const nameOf = (option: Option): string => {
  if (option.do === 'take') return option.kind;
  return option.do === 'set down' ? `${option.job.from} to ${option.job.to}` : option.do;
};
const show = (plan: BuildingPlan | undefined, situation: Situation): string[] =>
  optionsBy(plan, situation).map(nameOf);

test('without a plan nothing changes', () => {
  expect(optionsBy(undefined, ALONE)).toEqual(optionsIn(ALONE));
});

describe('one tree after the other', () => {
  test('the tree that needs least is finished first, and only then a new one begins', () => {
    expect(show('tree-by-tree', ALONE)).toEqual(['cone']);
    const next = { ...ALONE, jobs: ALONE.jobs.slice(1) };
    expect(show('tree-by-tree', next)).toEqual(['block']);
    expect(show('tree-by-tree', { ...ALONE, jobs: [job(2, 0, 1)] })).toEqual(['block']);
  });

  test('it goes on with another tree when there is no cone for this one', () => {
    expect(show('tree-by-tree', { ...ALONE, supply: ['block', 'block'] })).toEqual(['block']);
  });

  test('a robot that carries a whole tree finishes the one that has begun', () => {
    expect(show('tree-by-tree', WHOLE)).toEqual(['block', 'cone']);
    const [block] = optionsBy('tree-by-tree', { ...WHOLE, load: ['block'], jobs: [job(0, 1, 2)] });
    expect(nameOf(block!)).toBe('1 to 2');
  });
});

describe('all blocks first', () => {
  test('cones wait while there is time for them later', () => {
    expect(show('blocks-first', ALONE)).toEqual(['block', 'block', 'block']);
  });

  test('it goes over to the cones when the time is just enough for all of them', () => {
    // One stack waits. Finishing the second one takes two moves, and then two cones four more.
    const started = { ...ALONE, jobs: ALONE.jobs.slice(0, 2) };
    expect(show('blocks-first', { ...started, timeLeft: 61 })).toEqual(['block']);
    expect(show('blocks-first', { ...started, timeLeft: 59 })).toEqual(['cone']);
  });

  test('when the last cone has its place, the rest of the time is for blocks again', () => {
    const late = { ...ALONE, jobs: [job(2, 0, 1)], timeLeft: 25 };
    expect(show('blocks-first', late)).toEqual(['block']);
  });

  test('a robot that cannot reach the top of two blocks brings the second one with the cone', () => {
    expect(show('blocks-first', WHOLE)).toEqual(['block']);
    expect(optionsBy('blocks-first', WHOLE)[0]!.seconds).toBe(20);
    expect(show('blocks-first', { ...WHOLE, timeLeft: 45 })).toEqual(['block', 'cone']);
  });
});

test('nearest first: every piece is as good as the best one, and nothing else changes', () => {
  const situation = { ...WHOLE, loose: 1 };
  const [plain, level] = [optionsIn(situation), optionsBy('nearest-first', situation)];
  const price = priceOf(level);
  expect(price).toBe(priceOf(plain));
  const losses = level
    .filter((option) => option.do === 'take')
    .map((option) => lossBy(option, price));
  expect(losses.length).toBeGreaterThan(1);
  expect(new Set(losses).size).toBe(1);
  const others = (options: Option[]) => options.filter((option) => option.do !== 'take');
  expect(others(level)).toEqual(others(plain));
});

test.each(['tree-by-tree', 'blocks-first', 'nearest-first'] as const)(
  '%s: what is in the hand is never carried back while it fits somewhere',
  (plan) => {
    for (const load of [['block'], ['cone'], ['block', 'cone']] as const) {
      const jobs = [job(4, 3 - load.length, 3)].filter(() => load.at(-1) === 'cone');
      const fits = load.length === 1 && load[0] === 'block' ? [job(4, 0, 1)] : jobs;
      const names = show(plan, { ...ALONE, load, jobs: fits, capacity: 3 });
      expect(names).not.toContain('put back');
      expect(names.length).toBeGreaterThan(0);
    }
    expect(show(plan, { ...ALONE, load: ['cone'], jobs: [] })).toEqual(['put back']);
  },
);
