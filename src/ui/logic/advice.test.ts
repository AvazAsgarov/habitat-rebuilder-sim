import { describe, expect, test } from 'vitest';
import { RULES, type RuleId } from '../../spec/rules';
import { adviceFor, type OwnMatch } from './advice';
import type { Bill, BillLine } from './bill';
import type { Reason } from './work';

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
  more: Partial<OwnMatch> = {},
) =>
  adviceFor({
    bill: { earned, end: [], play: costliest ? [costliest] : [], total: 0, costliest },
    trees,
    treeValue: 140,
    measured: known,
    ...{ team: 'red', pace: 'calm', level: 'easy', capacity: 1 },
    ...{ hasPlaced: false, hasBuilt: false },
    ...more,
  });

test('the next goal is one more tree, and never more than this robot can do', () => {
  expect(after(1)).toEqual({
    title: 'Try for 2 trees',
    text: 'You finished 1 tree. A careful driver gets 3 at full speed.',
  });
  expect(after(2).title).toBe('Try for 3 trees');
  expect(after(3)).toEqual({
    title: 'Try for 4 trees',
    text: 'You finished 3 trees. A perfect driver gets 4 at full speed.',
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
  expect(advise(0, blocks, line('P-WALL')).title).toBe('Now finish a tree');
  expect(advise(0, blocks, line('P-WALL')).text).toContain('140 points');
});

test('nobody is told to do for the first time what they have done before', () => {
  const placed = { hasPlaced: true };
  // The block fell out again, so nothing counts.
  expect(advise(0, [], null, measured, placed).title).toBe('Now finish a tree');
  const built = { hasPlaced: true, hasBuilt: true };
  expect(advise(0, [], null, measured, built).title).toBe('Finish a tree again');
  expect(advise(1, [line('S-TREE')], null, measured, built).title).toBe('Try for 2 trees');
});

test('a mistake comes first when it cost as much as a tree', () => {
  expect(after(1, line('P-HIT')).title).toBe('Try for 2 trees');
  expect(after(1, line('P-HIT', 2))).toEqual({
    title: 'Do not hit the other robot',
    text: `This cost you 200. ${RULES['P-HIT'].tip}`,
  });
  expect(after(0, line('P-CROSS', 10)).title).toBe('Stay on your side');
});

describe('several mistakes', () => {
  const [hit, crossing] = [line('P-HIT'), line('P-CROSS')];
  const loose = line('P-LOOSE', 2);
  /** One tree, and these penalties. The first one cost the most. */
  const lost = (play: BillLine[], end: BillLine[], more: Partial<OwnMatch> = {}) =>
    advise(1, [line('S-TREE')], null, measured, {
      bill: { earned: [line('S-TREE')], end, play, total: 0, costliest: play[0]! },
      ...more,
    });

  test('come first when together they cost as much as a tree, and the costliest is named', () => {
    expect(lost([hit, crossing], [])).toEqual({
      title: 'Do not hit the other robot',
      text: `This cost you 100 of the 150 that you lost. ${RULES['P-HIT'].tip}`,
    });
    expect(lost([hit], [line('P-WALL')]).title).toBe('Try for 2 trees');
    expect(lost([hit], [loose]).text).toContain('100 of the 200');
  });

  test('come first when the match would not have been lost without them', () => {
    const defeat = (margin: number) => ({ defeat: { margin, reason: null } });
    const few = [line('P-WALL')];
    expect(lost([hit], few, defeat(120)).title).toBe('Do not hit the other robot');
    expect(lost([hit], few, defeat(121)).title).toBe('Try for 2 trees');
  });
});

test('a small mistake is the next step when there is no tree left to gain', () => {
  expect(after(4, line('P-WALL')).title).toBe('Keep the pieces off the wall');
});

test('whoever can hardly do more on blue learns the other side, where everything is mirrored', () => {
  const done = [line('S-TREE', 8)];
  expect(advise(8, done, null, measured, { team: 'blue' })).toEqual({
    title: 'Now try the red side',
    text: 'You finished 8 trees. In a real match you may have to start there.',
    change: { label: 'Play red', settings: { side: 'red' } },
  });
});

describe('after a defeat', () => {
  const lost = (
    kind: Reason['kind'],
    more: Partial<OwnMatch> = {},
    penalty: BillLine | null = null,
    margin = 280,
  ) =>
    advise(4, [line('S-TREE', 4)], penalty, null, {
      ...{ defeat: { margin, reason: { kind, text: '' } }, ...more },
    });

  test('at a slower speed than the bot the next speed is the advice, and one button away', () => {
    expect(lost('speed')).toMatchObject({
      title: 'Try Normal speed',
      change: { label: 'Normal speed', settings: { pace: 'normal' } },
    });
    expect(lost('speed', { pace: 'normal' })).toMatchObject({
      title: 'Try Full speed',
      change: { label: 'Full speed', settings: { pace: 'full' } },
    });
  });

  test('whoever stood still moves the arm on the way, with the keys of the own level', () => {
    expect(lost('stood').text).toBe('Press the next position before you arrive.');
    expect(lost('stood', { level: 'hard' }).text).toBe('Move the arm before you arrive.');
  });

  test('a load that is too small helps only a robot that can carry more', () => {
    expect(lost('load', { capacity: 3 }).text).toBe('Your robot can carry 3 pieces.');
    expect(lost('load').title).toBe('Try for 5 trees');
  });

  test('a penalty comes first when the match would not have been lost without it', () => {
    const hit = line('P-HIT');
    expect(lost('speed', {}, hit, 100).title).toBe('Do not hit the other robot');
    expect(lost('speed', {}, hit, 101).title).toBe('Try Normal speed');
  });

  test('without a reason it is the next tree, as always', () => {
    const defeat = { margin: 280, reason: null };
    expect(advise(4, [line('S-TREE', 4)], null, null, { defeat }).title).toBe('Try for 5 trees');
    for (const kind of ['trips', 'nothing'] as const) {
      expect(lost(kind).title).toBe('Try for 5 trees');
    }
  });
});

test('every penalty has an order, not only a name', () => {
  for (const { id, title, points } of Object.values(RULES).filter(({ points }) => points < 0)) {
    const advice = after(4, line(id));
    expect(advice.title, id).toMatch(/^(Keep|Leave|Stay|Do not|Never|Pick up)\b/);
    expect(advice.title).not.toBe(title);
    expect(advice.text).toContain(`${-points}. `);
  }
});
