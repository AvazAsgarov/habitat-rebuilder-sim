import { expect, test } from 'vitest';
import type { DrillStatus } from './drill';
import { SteadyInstruction } from './steady';

const says = (task: string, keys?: DrillStatus['keys']): DrillStatus => ({
  task,
  ...(keys && { keys }),
  done: 1,
  of: 3,
  value: null,
  marks: [],
});

test('a sentence that flickers changes at most every 0.3 s', () => {
  const steady = new SteadyInstruction();
  let last = '';
  const changes: number[] = [];
  // Five changes in a tenth of a second, as when a hand opens, and then the new one stays.
  for (let step = 0; step < 120; step++) {
    const isNew = step >= 13 || Math.floor(step / 2.5) % 2 === 1;
    const { task } = steady.hold(
      says(isNew ? 'Take the hand away:' : 'Let go:'),
      step / 120,
      false,
    );
    if (task !== last) changes.push(step / 120);
    last = task;
  }
  expect(last).toBe('Take the hand away:');
  expect(changes.length).toBeLessThanOrEqual(3);
  changes.slice(1).forEach((time, i) => expect(time - changes[i]!).toBeGreaterThanOrEqual(0.3));
});

test('a sentence that has stood long enough changes at once, with its keys', () => {
  const steady = new SteadyInstruction();
  steady.hold(says('Go down:', ['pose:place-1']), 0, false);
  const next = says('Let go:', ['grip']);
  expect(steady.hold(next, 0.31, false)).toEqual(next);
  // Without a key there is none left over from the sentence before.
  expect(steady.hold(says('Set the next piece on top.'), 0.7, false).keys).toBeUndefined();
});

test('another key for the same sentence is another sentence', () => {
  const steady = new SteadyInstruction();
  steady.hold(says('Go down:', ['pose:place-1']), 0, false);
  const next = says('Go down:', ['pose:place-2']);
  expect(steady.hold(next, 0.1, false).keys).toEqual(['pose:place-1']);
  expect(steady.hold(next, 0.3, false).keys).toEqual(['pose:place-2']);
});

test('everything else in the status is always the newest, and the end waits for nothing', () => {
  const steady = new SteadyInstruction();
  steady.hold(says('Let go:', ['grip']), 0, false);
  const next = { ...says('Take the hand away:'), done: 2, value: 31 };
  expect(steady.hold(next, 0.1, false)).toEqual({ ...next, task: 'Let go:', keys: ['grip'] });
  expect(steady.hold(says('You lost a block.'), 0.11, true).task).toBe('You lost a block.');
});
