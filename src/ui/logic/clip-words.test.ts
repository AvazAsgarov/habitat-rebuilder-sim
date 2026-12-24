import { describe, expect, test } from 'vitest';
import type { Clip } from '../../modes/clips';
import { RULES, type RuleId } from '../../spec/rules';
import { clipPoints, clipWords, totalAt } from './clip-words';

const clip = (change: Partial<Clip>): Clip => ({
  kind: 'penalty',
  team: 'blue',
  rule: 'P-LOOSE',
  points: -50,
  count: 1,
  time: 10,
  told: 10,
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

test('the score beside a card has its points at once, and never twice', () => {
  const tree = clip({ kind: 'tree', rule: 'S-TREE', points: 140, told: 10.25 });
  const at = (elapsed: number, total: number, shown: Clip | null = tree): number =>
    totalAt({ elapsed, scores: { blue: { total } as never } }, 'blue', shown);
  expect(at(9.9, 0)).toBe(0);
  expect(at(9.99, 0)).toBe(140);
  expect(at(10.2, 0)).toBe(140);
  expect(at(10.25, 140)).toBe(140);
  expect(at(10, 0, null)).toBe(0);
  expect(at(10, 0, { ...tree, team: 'red' })).toBe(0);
  // A penalty during play is on the display at the same step.
  expect(at(10, -50, clip({}))).toBe(-50);
});

test('a tree that fell says whose it was', () => {
  const fall = clip({ kind: 'fall', rule: 'S-TREE', points: -140 });
  expect(clipWords(fall, 'blue').title).toBe('Your tree fell');
  expect(clipWords(fall, 'red').title).toBe('The bot\u2019s tree fell');
  expect(clipPoints(fall)).toBe('\u2212140');
  expect(clipPoints(clip({ points: 140 }))).toBe('+140');
});
