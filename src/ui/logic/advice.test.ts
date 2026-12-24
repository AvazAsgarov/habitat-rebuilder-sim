import { expect, test } from 'vitest';
import { RULES, type RuleId } from '../../spec/rules';
import { adviceFor } from './advice';
import type { Bill, BillLine } from './bill';

const line = (id: RuleId, count = 1): BillLine => ({
  rule: RULES[id],
  count,
  each: RULES[id].points,
  sum: RULES[id].points * count,
  tip: RULES[id].tip,
  times: [],
});
const average = (trees: number) => ({ points: 0, trees, lowest: 0, highest: 0 });
const measured = { learner: average(3.6), expert: average(4) };

/** Advice after a match with this many trees, and with one kind of penalty. */
function after(
  trees: number,
  penalty: BillLine | null = null,
  known: typeof measured | null = measured,
) {
  const earned = trees > 0 ? [line('S-TREE', trees)] : [];
  return advise(trees, earned, penalty, known);
}
const advise = (
  trees: number,
  earned: Bill['earned'],
  costliest: BillLine | null,
  known: typeof measured | null = measured,
) =>
  adviceFor({
    bill: { earned, end: [], play: [], total: 0, costliest },
    trees,
    treeValue: 140,
    measured: known,
  });

test('the next goal is one more tree, and never more than this robot can do', () => {
  expect(after(1)).toEqual({
    title: 'Try for 2 trees',
    text: 'You finished 1 tree. A careful driver gets 3 with this robot.',
  });
  expect(after(2).title).toBe('Try for 3 trees');
  expect(after(3)).toEqual({
    title: 'Try for 4 trees',
    text: 'You finished 3 trees. A perfect driver gets 4 with this robot.',
  });
  expect(after(4).title).toBe('Try another robot');
  expect(after(8).title).toBe('Try another robot');
});

test('nobody is compared with numbers that are not known', () => {
  expect(after(1, null, null)).toEqual({ title: 'Try for 2 trees', text: 'You finished 1 tree.' });
  expect(after(8, null, null).title).toBe('Try another robot');
});

test('a first block and a first tree come before small mistakes', () => {
  expect(after(0, line('P-TOUCH')).title).toBe('Place one block first');
  const blocks = [line('S-BLOCK1', 2)];
  expect(advise(0, blocks, line('P-WALL')).title).toBe('Finish a tree first');
  expect(advise(0, blocks, line('P-WALL')).text).toContain('140 points');
});

test('a mistake comes first when it cost as much as a tree', () => {
  expect(after(1, line('P-HIT')).title).toBe('Try for 2 trees');
  expect(after(1, line('P-HIT', 2))).toEqual({
    title: 'Do not hit the other robot',
    text: `This cost you 200. ${RULES['P-HIT'].tip}`,
  });
  expect(after(0, line('P-CROSS', 10)).title).toBe('Stay on your side');
});

test('a small mistake is the next step when there is no tree left to gain', () => {
  expect(after(4, line('P-WALL')).title).toBe('Keep the pieces off the wall');
});

test('every penalty has an order, not only a name', () => {
  for (const { id, title, points } of Object.values(RULES).filter(({ points }) => points < 0)) {
    const advice = after(4, line(id));
    expect(advice.title, id).toMatch(/^(Keep|Leave|Stay|Do not|Never|Pick up)\b/);
    expect(advice.title).not.toBe(title);
    expect(advice.text).toContain(`${-points}. `);
  }
});
