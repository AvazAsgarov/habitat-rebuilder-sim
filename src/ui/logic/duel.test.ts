import { describe, expect, test } from 'vitest';
import { outcomeOf } from '../../modes';
import type { MatchResult } from '../../modes/types';
import type { Team } from '../../spec/field';
import { endingOf, headline, otherLevel, whatDecided } from './duel';
import { side, trees, type Counts } from './testing';

/** The player is blue unless a test says something else. */
function match(own: Counts, bot: Counts, player: Team = 'blue') {
  const other = player === 'blue' ? 'red' : 'blue';
  const opponent = { robotId: 'y', skill: 'rookie', team: other, ...side(other, bot) } as const;
  const result: MatchResult = {
    ...{ modeId: 'bot-match', robotId: 'x', seed: 1, seconds: 180, rewinds: 0 },
    ...side(player, own),
    level: 'easy',
    pace: 'calm',
    team: player,
    treeValue: 140,
    opponent,
  };
  const outcome = outcomeOf(result)!;
  const words = (isFriends: boolean) => ({
    title: headline(outcome, { team: player, isFriends }),
    why: whatDecided(outcome, [result.score, opponent.score], 140, isFriends),
  });
  return { ...words(false), ending: endingOf(outcome, player), friends: words(true) };
}

test('the headline says who won and by how much, and a draw is a draw', () => {
  expect(match(trees(1), {}).title).toBe('You win by 140');
  expect(match({ 'P-HIT': 1 }, {}).title).toBe('The bot wins by 100');
  expect(match(trees(1), trees(1)).title).toBe('A draw');
});

test('the words do not depend on the colour of the player', () => {
  const [red, blue] = [match(trees(1), trees(3), 'red'), match(trees(1), trees(3))];
  expect({ ...red, friends: null }).toEqual({ ...blue, friends: null });
});

test('between two friends the same words name the colours', () => {
  expect(match(trees(1), trees(3)).friends).toEqual({
    title: 'Red wins by 280',
    why: ['Finished trees: Blue 1, Red 3.'],
  });
  // The page has both bills, so nobody is told about penalties that decided nothing.
  expect(match(trees(1, { 'P-HIT': 1 }), trees(5)).friends.why).toHaveLength(1);
  expect(match({ 'S-BLOCK1': 5, 'P-LOOSE': 1 }, {}).friends).toEqual({
    title: 'A draw',
    why: ['Penalties: Blue \u221250, Red 0.'],
  });
  expect(match(trees(1), trees(1)).friends.why).toEqual([]);
});

describe('what decided it', () => {
  test('is named with the numbers of both teams, which stand in the bill', () => {
    expect(match(trees(1), trees(5)).why).toEqual(['Finished trees: you 1, the bot 5.']);
    expect(match(trees(1, { 'S-BLOCK1': 3 }), trees(1, { 'S-BLOCK1': 2 })).why).toEqual([
      'Single blocks: you 20 points, the bot 10.',
    ]);
    expect(match({ 'P-CROSS': 3 }, { 'P-WALL': 1 }).why).toEqual([
      'Penalties: you \u2212150, the bot \u221220.',
    ]);
  });

  test('is only what covers the difference, the biggest first', () => {
    const careless = { 'P-LOOSE': 3, 'P-CROSS': 2, 'P-HIT': 1 };
    expect(match(trees(1, careless), trees(3)).why).toEqual([
      'Penalties: you \u2212350, the bot 0.',
      'Finished trees: you 1, the bot 3.',
    ]);
    expect(match(trees(1, { 'P-WALL': 1 }), trees(5)).why).toEqual([
      'Finished trees: you 1, the bot 5.',
    ]);
  });

  test('never hides big penalties of the player after a defeat', () => {
    expect(match(trees(1, { 'P-HIT': 1 }), trees(5)).why).toEqual([
      'Finished trees: you 1, the bot 5.',
      'Your own penalties cost you 100.',
    ]);
    // Named once is enough.
    expect(match({ 'P-HIT': 3 }, {}).why).toHaveLength(1);
  });

  test('leaves them to the advice after a win, because they did not decide it', () => {
    expect(match(trees(4, { 'P-HIT': 3 }), {}).why).toEqual(['Finished trees: you 4, the bot 0.']);
  });

  test('after a draw it is the own penalties, or nothing at all', () => {
    expect(match({ 'S-BLOCK1': 5, 'P-LOOSE': 1 }, {}).why).toEqual([
      'Your penalties cost you 50. Without them you would have won.',
    ]);
    expect(match(trees(1), trees(1)).why).toEqual([]);
  });
});

test('the next level is offered after a win, an easier one only after a clear defeat', () => {
  expect(otherLevel('rookie', 'won', 10, 140)).toBe('regular');
  expect(otherLevel('champion', 'won', 500, 140)).toBeNull();
  expect(otherLevel('regular', 'draw', 0, 140)).toBeNull();
  expect(otherLevel('regular', 'lost', 279, 140)).toBeNull();
  expect(otherLevel('regular', 'lost', 280, 140)).toBe('rookie');
  expect(otherLevel('rookie', 'lost', 900, 140)).toBeNull();
});
