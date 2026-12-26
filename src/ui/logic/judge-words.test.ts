import { expect, test } from 'vitest';
import type { PenaltyId } from '../../spec/rules';
import { missedMost, percentOf, rulingWords, seenLine, wrongLine } from './judge-words';

test('100 % means that nothing was missed and nothing was wrong', () => {
  expect(percentOf({ right: 12, wrong: 0, missed: 0 })).toBe(100);
  expect(percentOf({ right: 299, wrong: 1, missed: 0 })).toBe(99);
  expect(percentOf({ right: 0, wrong: 0, missed: 0 })).toBe(100);
});

test('the lines below the mark', () => {
  const mark = { right: 9, wrong: 1, missed: 3 };
  expect(`${seenLine(mark)}, ${wrongLine(mark)}`).toBe('9 of 12 seen, 1 wrong call');
  expect(wrongLine({ ...mark, wrong: 0 })).toBe('no wrong calls');
  expect(wrongLine({ ...mark, wrong: 2 })).toBe('2 wrong calls');
});

test('the rule that was missed most is the one to look out for', () => {
  const missed = (...rules: PenaltyId[]) =>
    missedMost({ missed: rules.map((rule) => ({ rule, team: 'red', time: 1, until: 1 })) });
  expect(missed()).toBeNull();
  expect(missed('P-HIT', 'P-CROSS', 'P-CROSS', 'P-WALL')).toBe('P-CROSS');
  expect(missed('P-HIT', 'P-CROSS')).toBe('P-HIT');
});

test('after a wrong call nobody hears what the right one is', () => {
  const call = { rule: 'P-HIT', team: 'blue', time: 20 } as const;
  const said = (kind: 'wrong-team' | 'wrong-rule' | 'nothing') =>
    Object.values(rulingWords({ kind, call, violation: null })).join(' ');
  expect(said('wrong-team')).toBe('Not Blue Look at the other robot.');
  expect(said('wrong-rule')).toBe('Not this rule Blue did break another one.');
  expect(said('nothing')).toBe('No Blue did not do that just now.');
});
