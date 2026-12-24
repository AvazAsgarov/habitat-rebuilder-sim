import { expect, test } from 'vitest';
import type { RuleEvent, TeamScore } from '../../rules/types';
import { RULES, type RuleId } from '../../spec/rules';
import { makeBill, rowsOf, sumOf, whenOf } from './bill';

const event = (rule: RuleId, time = 180, points = RULES[rule].points): RuleEvent => ({
  rule,
  team: 'blue',
  points,
  time,
  pieces: [],
  at: [0, 0, 0],
});

function score(items: readonly RuleEvent[], log: readonly RuleEvent[] = []): TeamScore {
  const sum = (list: readonly RuleEvent[]) => list.reduce((total, item) => total + item.points, 0);
  const earned = sum(items.filter((item) => item.points > 0));
  const endPenalties = sum(items.filter((item) => item.points < 0));
  const playPenalties = sum(log);
  return {
    team: 'blue',
    earned,
    endPenalties,
    playPenalties,
    total: earned + endPenalties + playPenalties,
    trees: items.filter((item) => item.rule === 'S-TREE').length,
    items,
  };
}

test('a match adds up line by line', () => {
  const items = [
    event('S-CONE'),
    event('S-BLOCK1'),
    event('S-BLOCK2'),
    event('S-TREE'),
    event('S-BLOCK1'),
    event('P-LOOSE'),
    event('P-WALL'),
    event('P-LOOSE'),
  ];
  const log = [event('P-CROSS', 95.2), event('P-TOUCH', 40), event('P-CROSS', 12.5)];
  const final = score(items, log);
  const bill = makeBill(final, log);

  expect(bill.earned.map((line) => [line.rule.id, line.count, line.each, line.sum])).toEqual([
    ['S-BLOCK1', 2, 10, 20],
    ['S-BLOCK2', 1, 30, 30],
    ['S-CONE', 1, 50, 50],
    ['S-TREE', 1, 50, 50],
  ]);
  expect(bill.end.map((line) => [line.rule.id, line.sum])).toEqual([
    ['P-WALL', -20],
    ['P-LOOSE', -100],
  ]);
  expect(bill.play.map((line) => [line.rule.id, line.sum, line.times])).toEqual([
    ['P-CROSS', -100, [12.5, 95.2]],
    ['P-TOUCH', -50, [40]],
  ]);
  expect(sumOf(bill.earned)).toBe(final.earned);
  expect(sumOf(bill.end)).toBe(final.endPenalties);
  expect(sumOf(bill.play)).toBe(final.playPenalties);
  expect(bill.total).toBe(final.total);
});

test('an empty match is an empty bill', () => {
  expect(makeBill(score([]), [])).toEqual({
    earned: [],
    end: [],
    play: [],
    total: 0,
    costliest: null,
  });
});

test('a tree bonus worth nothing gets no line', () => {
  const items = [event('S-BLOCK1'), event('S-BLOCK2'), event('S-CONE'), event('S-TREE', 180, 0)];
  const bill = makeBill(score(items), []);
  expect(bill.earned.map((line) => line.rule.id)).toEqual(['S-BLOCK1', 'S-BLOCK2', 'S-CONE']);
  expect(bill.total).toBe(90);
});

test('the opponent pays for its own penalties', () => {
  const log = [event('P-HIT', 20), { ...event('P-HIT', 30), team: 'red' as const }];
  expect(makeBill(score([], [log[0]!]), log).total).toBe(-100);
});

test('lines with different points say so', () => {
  const bill = makeBill(score([event('P-WALL'), event('P-WALL', 180, -40)]), []);
  expect(bill.end[0]).toMatchObject({ count: 2, each: null, sum: -60 });
});

test('the costliest line counts the whole rule, not one entry', () => {
  const log = [event('P-CROSS', 1), event('P-CROSS', 2), event('P-CROSS', 3), event('P-HIT', 4)];
  expect(makeBill(score([event('P-WALL')], log), log).costliest?.rule.id).toBe('P-CROSS');
});

test('two bills stand side by side, one row per rule in the order of the rules', () => {
  const earned = (...ids: RuleId[]) => makeBill(score(ids.map((id) => event(id))), []).earned;
  const rows = rowsOf([earned('S-CONE', 'S-BLOCK1', 'S-BLOCK1'), earned('S-BLOCK2', 'S-BLOCK1')]);
  expect(rows.map(({ rule, lines }) => [rule.id, ...lines.map((line) => line?.count)])).toEqual([
    ['S-BLOCK1', 2, 1],
    ['S-BLOCK2', undefined, 1],
    ['S-CONE', 1, undefined],
  ]);
});

test('many penalties of one kind are a number and their first time', () => {
  const during = (...times: number[]) => {
    const log = times.map((time) => event('P-CROSS', time));
    return makeBill(score([], log), log).play[0]!;
  };
  expect(whenOf(during(70, 16, 120), 180)).toBe('3 times, first at 2:44. ');
  expect(whenOf(during(16), 180)).toBe('Once, at 2:44. ');
  expect(whenOf(during(72, 75), null)).toBe('2 times, first after 1:12. ');
});
