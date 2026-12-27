import { describe, expect, test } from 'vitest';
import type { Clip } from '../../modes/clips';
import { RULES, type RuleId } from '../../spec/rules';
import { clipPoints, clipWords } from './clip-words';

/** A single player. */
const BLUE = { team: 'blue', isFriends: false } as const;
const RED = { team: 'red', isFriends: false } as const;
const FRIENDS = { team: 'blue', isFriends: true } as const;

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
  const { side, title, reason, lead } = clipWords(clip({}), BLUE);
  expect({ side, title, reason, lead }).toEqual({
    side: 'you',
    title: RULES['P-LOOSE'].title,
    reason: RULES['P-LOOSE'].reason,
    lead: null,
  });
  expect(clipWords(clip({ count: 2 }), BLUE).title).toBe(`2 \u00d7 ${RULES['P-LOOSE'].title}`);
});

test('several pieces in one scene are not spoken of as one', () => {
  for (const rule of ['P-LOOSE', 'P-WALL', 'P-TREE'] as const) {
    expect(clipWords(clip({ rule }), BLUE).reason, rule).toMatch(/^A piece /);
    const [own, foreign] = [BLUE, RED].map(
      (player) => clipWords(clip({ rule, count: 3 }), player).reason,
    );
    expect(own, rule).toMatch(/^Pieces /);
    expect(foreign, rule).toMatch(/^Pieces /);
    expect(foreign, rule).not.toMatch(/\byour?\b/i);
  }
});

test('between two friends every sentence says a colour and speaks to nobody', () => {
  const rules = Object.keys(RULES) as RuleId[];
  for (const team of ['blue', 'red'] as const) {
    for (const rule of rules.filter((id) => id.startsWith('P-'))) {
      const { side, reason } = clipWords(clip({ rule, team }), FRIENDS);
      expect(side).toBe(team);
      expect(reason, rule).not.toMatch(/\b(your?|bot)\b/i);
    }
  }
  expect(clipWords(clip({ rule: 'P-HIT', team: 'red' }), FRIENDS).reason).toBe(
    'Red ran into Blue\u2019s robot or pushed it away.',
  );
  const fall = clip({ kind: 'fall', rule: 'S-TREE', team: 'red', leader: 'blue' });
  expect(clipWords(fall, FRIENDS)).toMatchObject({
    title: 'Red\u2019s tree fell',
    lead: 'Blue takes the lead',
  });
});

test('no sentence blames the player for what the bot did', () => {
  const rules = Object.keys(RULES) as RuleId[];
  for (const rule of rules.filter((id) => id.startsWith('P-'))) {
    const { side, reason } = clipWords(clip({ rule }), RED);
    expect(side).toBe('bot');
    expect(reason, rule).not.toMatch(/\byou\b/i);
  }
});

describe('a new leader', () => {
  test('is news beside the points that brought the lead', () => {
    const tree = clip({ kind: 'tree', rule: 'S-TREE', points: 140, leader: 'blue' });
    expect(clipWords(tree, BLUE).lead).toBe('You take the lead');
    expect(clipWords(tree, RED).lead).toBe('The bot takes the lead');
  });

  test('has a scene of its own, with points or without', () => {
    const lead = clip({ kind: 'lead', rule: 'S-BLOCK2', points: 20 });
    expect(clipWords(lead, BLUE)).toMatchObject({ title: 'You take the lead', lead: null });
    const given = clip({ kind: 'lead', rule: null, points: 0 });
    expect(clipWords(given, BLUE).reason).toBe('The bot lost points.');
    expect(clipWords(given, RED).reason).toBe('You lost points.');
    expect(clipPoints(given)).toBe('1st');
  });

  test('by a mistake that was put right does not speak of the mistake', () => {
    for (const rule of ['P-LOOSE', 'P-WALL', 'P-TREE'] as const) {
      const lead = clip({ kind: 'lead', rule, points: -RULES[rule].points });
      for (const player of [BLUE, RED]) {
        const { reason } = clipWords(lead, player);
        expect(reason).not.toBe(RULES[rule].reason);
        expect(reason).not.toMatch(/\byour?\b/i);
      }
    }
  });
});

test('a tree is explained at the moment at which it was finished, not at the end', () => {
  const tree = clip({ kind: 'tree', rule: 'S-TREE', points: 140 });
  expect(clipWords(tree, BLUE).reason).not.toMatch(/still|end/);
});

test('a tree that fell says whose it was', () => {
  const fall = clip({ kind: 'fall', rule: 'S-TREE', points: -140 });
  expect(clipWords(fall, BLUE).title).toBe('Your tree fell');
  expect(clipWords(fall, RED).title).toBe('The bot\u2019s tree fell');
  expect(clipPoints(fall)).toBe('\u2212140');
  expect(clipPoints(clip({ points: 140 }))).toBe('+140');
});

test('a crossing beside the nursery speaks of the nursery, not of two tapes', () => {
  const crossing = clip({ rule: 'P-CROSS', inLane: true });
  expect(clipWords(crossing, BLUE)).toMatchObject({
    title: 'Wrong side of the nursery',
    reason: "Your robot drove out of the nursery onto the opponent's side.",
  });
  expect(clipWords(crossing, RED).reason).toBe('The bot drove out of the nursery onto your side.');
  expect(clipWords(clip({ rule: 'P-CROSS' }), RED).reason).toMatch(/both tapes/);
});

test('a crossing at the bumper speaks of the bumper, for you and for the bot', () => {
  const crossing = clip({ rule: 'P-CROSS', onBumper: true });
  expect(clipWords(crossing, BLUE)).toMatchObject({
    title: 'Wrong half of the bumper',
    reason: "Your robot drove onto the opponent's half of the bumper.",
  });
  expect(clipWords(crossing, RED).reason).toBe('The bot drove onto your half of the bumper.');
  const between = 'Blue drove onto Red\u2019s half of the bumper.';
  expect(clipWords(crossing, FRIENDS).reason).toBe(between);
});
