import { describe, expect, test } from 'vitest';
import type { Clip } from '../../modes/clips';
import { RULES, type RuleId } from '../../spec/rules';
import { clipPoints, clipWords } from './clip-words';

const clip = (change: Partial<Clip>): Clip => ({
  kind: 'penalty',
  team: 'blue',
  rule: 'P-LOOSE',
  points: -50,
  count: 1,
  time: 10,
  first: 10,
  from: 7,
  to: 12,
  at: null,
  pieces: [],
  ...change,
});

test('a penalty has the words of its card', () => {
  const { side, title, reason, lead } = clipWords(clip({}), 'blue');
  expect({ side, title, reason, lead }).toEqual({
    side: 'you',
    title: RULES['P-LOOSE'].title,
    reason: RULES['P-LOOSE'].reason,
    lead: null,
  });
  expect(clipWords(clip({ count: 2 }), 'blue').title).toBe(`2 \u00d7 ${RULES['P-LOOSE'].title}`);
});

test('several pieces in one scene are not spoken of as one', () => {
  for (const rule of ['P-LOOSE', 'P-WALL', 'P-TREE'] as const) {
    expect(clipWords(clip({ rule }), 'blue').reason, rule).toMatch(/^A piece /);
    const [own, foreign] = (['blue', 'red'] as const).map(
      (player) => clipWords(clip({ rule, count: 3 }), player).reason,
    );
    expect(own, rule).toMatch(/^Pieces /);
    expect(foreign, rule).toMatch(/^Pieces /);
    expect(foreign, rule).not.toMatch(/\byour?\b/i);
  }
});

test('no sentence blames the player for what the bot did', () => {
  const rules = Object.keys(RULES) as RuleId[];
  for (const rule of rules.filter((id) => id.startsWith('P-'))) {
    const { side, reason } = clipWords(clip({ rule }), 'red');
    expect(side).toBe('bot');
    expect(reason, rule).not.toMatch(/\byou\b/i);
  }
});

describe('a new leader', () => {
  test('is news beside the points that brought the lead', () => {
    const tree = clip({ kind: 'tree', rule: 'S-TREE', points: 140, leader: 'blue' });
    expect(clipWords(tree, 'blue').lead).toBe('You take the lead');
    expect(clipWords(tree, 'red').lead).toBe('The bot takes the lead');
  });

  test('has a scene of its own, with points or without', () => {
    const lead = clip({ kind: 'lead', rule: 'S-BLOCK2', points: 20 });
    expect(clipWords(lead, 'blue')).toMatchObject({ title: 'You take the lead', lead: null });
    const given = clip({ kind: 'lead', rule: null, points: 0 });
    expect(clipWords(given, 'blue').reason).toBe('The bot lost points.');
    expect(clipWords(given, 'red').reason).toBe('You lost points.');
    expect(clipPoints(given)).toBe('1st');
  });

  test('by a mistake that was put right does not speak of the mistake', () => {
    for (const rule of ['P-LOOSE', 'P-WALL', 'P-TREE'] as const) {
      const lead = clip({ kind: 'lead', rule, points: -RULES[rule].points });
      for (const player of ['blue', 'red'] as const) {
        const { reason } = clipWords(lead, player);
        expect(reason).not.toBe(RULES[rule].reason);
        expect(reason).not.toMatch(/\byour?\b/i);
      }
    }
  });
});

test('a tree is explained at the moment at which it was finished, not at the end', () => {
  const tree = clip({ kind: 'tree', rule: 'S-TREE', points: 140 });
  expect(clipWords(tree, 'blue').reason).not.toMatch(/still|end/);
});

test('a tree that fell says whose it was', () => {
  const fall = clip({ kind: 'fall', rule: 'S-TREE', points: -140 });
  expect(clipWords(fall, 'blue').title).toBe('Your tree fell');
  expect(clipWords(fall, 'red').title).toBe('The bot\u2019s tree fell');
  expect(clipPoints(fall)).toBe('\u2212140');
  expect(clipPoints(clip({ points: 140 }))).toBe('+140');
});

test('a crossing at the bumper speaks of the bumper, for you and for the bot', () => {
  const crossing = clip({ rule: 'P-CROSS', onBumper: true });
  expect(clipWords(crossing, 'blue')).toMatchObject({
    title: 'Wrong half of the bumper',
    reason: "Your robot drove onto the opponent's half of the bumper.",
  });
  expect(clipWords(crossing, 'red').reason).toBe('The bot drove onto your half of the bumper.');
});
