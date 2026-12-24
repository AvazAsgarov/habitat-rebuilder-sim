import { expect, test } from 'vitest';
import { RULES } from '../../spec/rules';
import type { Bill, BillLine } from './bill';
import { compareWithBest, nextStep } from './verdict';

const line = (id: 'S-BLOCK1' | 'P-FIELD', count = 1): BillLine => ({
  rule: RULES[id],
  count,
  each: RULES[id].points,
  sum: RULES[id].points * count,
  times: [],
});
const bill = (more: Partial<Bill>): Bill => ({
  earned: [],
  end: [],
  play: [],
  total: 0,
  costliest: null,
  ...more,
});

const contest = { mode: 'Solo match', robot: 'Tree Lifter', treeValue: 90 } as const;
const compare = (total: number, best: number): string =>
  compareWithBest(total, { total: best, level: 'easy' }, contest);

test('compares with the best result so far and names the help it was reached with', () => {
  expect(compare(240, 190)).toBe('New best! 50 more than 190 with Easy help.');
  expect(compare(190, 190)).toBe('The same as your best, 190 with Easy help.');
  expect(compare(140, 190)).toBe('50 below your best, 190 with Easy help.');
  expect(compare(-60, 190)).toBe(
    'A hard match. Every team has them. Your best is still 190 with Easy help.',
  );
  expect(compare(-50, -300)).toBe('New best! 250 more than \u2212300 with Easy help.');
});

test('a first result is the first in this mode, with this robot and this tree value', () => {
  const text = compareWithBest(140, null, contest);
  expect(text).toContain('first result in Solo match with Tree Lifter and 90 points');
});

test('a bad match gets one concrete next step', () => {
  const step = nextStep(bill({ total: -290, costliest: line('P-FIELD') }));
  expect(step.text).toContain('this match gives 10.');
  expect(step.text).toContain(RULES['P-FIELD'].tip);
});

test('an empty and a clean match get one too', () => {
  expect(nextStep(bill({})).text).toContain('10 points');
  expect(nextStep(bill({ earned: [line('S-BLOCK1')], total: 10 })).title).toBe('No penalties');
});
