import { describe, expect, test } from 'vitest';
import { outcomeOf } from '../../modes';
import type { RuleEvent, TeamScore } from '../../rules/types';
import type { Team } from '../../spec/field';
import { RULES, type RuleId } from '../../spec/rules';
import { makeBill } from './bill';
import { endingOf, headline, nextTry, otherLevel, sideBySide, whatDecided } from './duel';

type Counts = Partial<Record<RuleId, number>>;
const TREE: Counts = { 'S-BLOCK1': 1, 'S-BLOCK2': 1, 'S-CONE': 1, 'S-TREE': 1 };
const trees = (count: number, more: Counts = {}): Counts => ({
  ...Object.fromEntries(Object.keys(TREE).map((id) => [id, count])),
  ...more,
});
const PLAY = ['P-CROSS', 'P-TOUCH', 'P-CARRY', 'P-FIELD', 'P-HIT'];

function side(team: Team, counts: Counts): { score: TeamScore; log: RuleEvent[] } {
  const events = (Object.entries(counts) as [RuleId, number][]).flatMap(([rule, count]) =>
    Array.from({ length: count }, (_, index) => ({
      ...{
        rule,
        team,
        points: RULES[rule].points,
        time: index,
        pieces: [],
        at: [0, 0, 0] as const,
      },
    })),
  );
  const log = events.filter(({ rule }) => PLAY.includes(rule));
  const items = events.filter(({ rule }) => !PLAY.includes(rule));
  const sum = (list: readonly RuleEvent[]) => list.reduce((all, { points }) => all + points, 0);
  const earned = sum(items.filter(({ points }) => points > 0));
  const endPenalties = sum(items) - earned;
  const total = earned + endPenalties + sum(log);
  const finished = counts['S-TREE'] ?? 0;
  const score = {
    team,
    earned,
    endPenalties,
    playPenalties: sum(log),
    total,
    trees: finished,
    items,
  };
  return { score, log };
}

/** The player is blue in every match except the last tests. */
function match(own: Counts, bot: Counts, player: Team = 'blue') {
  const other = player === 'blue' ? 'red' : 'blue';
  const options = { modeId: 'bot-match', robotId: 'x', seed: 1, seconds: 180 } as const;
  const outcome = outcomeOf({
    ...options,
    ...side(player, own),
    level: 'easy',
    team: player,
    treeValue: 140,
    opponent: { robotId: 'y', skill: 'rookie', team: other, ...side(other, bot) },
  })!;
  const { score, log } = side(player, own);
  const ending = endingOf(outcome, player);
  return {
    title: headline(outcome, player),
    why: whatDecided(outcome, player),
    next: nextTry(makeBill(score, log), ending, outcome.margin, 140),
  };
}

describe('who won', () => {
  test('is said with the difference, and a draw is a draw', () => {
    expect(match(trees(1), {}).title).toBe('You win by 140');
    expect(match({ 'P-HIT': 1 }, {}).title).toBe('The bot wins by 100');
    expect(match(trees(1), trees(1)).title).toBe('A draw');
  });

  test('does not depend on the colour of the player', () => {
    expect(match(trees(1), trees(3), 'red')).toEqual(match(trees(1), trees(3)));
  });
});

describe('what decided it', () => {
  test('more trees', () => {
    expect(match(trees(1), trees(3)).why).toBe('Trees decided it: the bot finished 3, you 1.');
  });

  test('single blocks', () => {
    expect(match({ 'S-BLOCK1': 2 }, {}).why).toBe(
      'Single blocks decided it: they gave you 20, the bot nothing.',
    );
  });

  test('a mistake that cost more than the difference turns the match around', () => {
    expect(match(trees(1, { 'P-LOOSE': 2 }), { 'S-BLOCK1': 5 }).why).toBe(
      '\u201cLoose piece\u201d decided it: it cost you 100, the bot nothing. Without it you would have won by 90.',
    );
    expect(match(trees(1, { 'P-CARRY': 1 }), trees(3)).why).not.toContain('Without');
    expect(match(trees(2, { 'P-FIELD': 1 }), trees(4)).why).toBe(
      '\u201cToo many loose pieces\u201d decided it: it cost you 300, the bot nothing.',
    );
    expect(match(trees(1, { 'P-FIELD': 1 }), trees(3)).why).not.toContain('Without');
  });

  test('the bot can throw a match away as well', () => {
    expect(match({ 'S-BLOCK1': 1 }, { 'S-BLOCK1': 1, 'P-HIT': 1 }).why).toBe(
      '\u201cHitting the opponent\u201d decided it: it cost the bot 100, you nothing. Without it the match would have been a draw.',
    );
  });

  test('what helped the loser is named when it did not turn the match', () => {
    expect(match(trees(3, { 'P-CROSS': 1 }), trees(1)).why).toBe(
      'Trees decided it: you finished 3, the bot 1. \u201cCrossing the border\u201d cost you 50 more.',
    );
  });

  test('many mistakes together can weigh more than the trees', () => {
    const careless = { 'P-LOOSE': 3, 'P-CROSS': 2, 'P-HIT': 1 };
    expect(match(careless, trees(2)).why).toBe(
      'Penalties decided it: they cost you 350 more than the bot.',
    );
    expect(match(trees(1, careless), trees(1, { 'P-CROSS': 1 })).why).toBe(
      'Penalties decided it: they cost you 300 more than the bot.',
    );
    expect(match(trees(3, careless), trees(1)).why).toBe(
      'Penalties decided it: they cost you 350 more than the bot. Without \u201cLoose piece\u201d you would have won by 80.',
    );
  });

  test('a draw names both sides of the scale', () => {
    expect(match(trees(1, { 'P-LOOSE': 2 }), { 'S-BLOCK1': 1, 'S-BLOCK2': 1 }).why).toBe(
      'Finished trees gave you 140 more. \u201cLoose piece\u201d cost you 100 more.',
    );
    expect(match({}, {}).why).toBe('Both teams did exactly the same.');
  });
});

describe('what to try next', () => {
  test('is the costliest mistake first', () => {
    const { next } = match(trees(2, { 'P-WALL': 1, 'P-LOOSE': 1 }), {});
    expect(next).toEqual({ title: 'Work on this: loose piece', text: RULES['P-LOOSE'].tip });
  });

  test('is a sum that adds up after a clean defeat', () => {
    expect(match(trees(1), trees(2)).next.text).toContain('2 more finished trees');
    expect(match(trees(1), trees(1, { 'S-BLOCK1': 2 })).next.text).toContain(
      '1 more finished tree ',
    );
  });

  test('is one block for a team without points', () => {
    expect(match({}, trees(1)).next.title).toBe('Try this first');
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

test('both bills stand side by side, one row per rule in the order of the rules', () => {
  const bill = (team: Team, counts: Counts) => {
    const { score, log } = side(team, counts);
    return makeBill(score, log).earned;
  };
  const rows = sideBySide(bill('blue', { 'S-CONE': 1, 'S-BLOCK1': 2 }), bill('red', trees(1)));
  expect(rows.map(({ own, bot }) => [(own ?? bot)!.rule.id, own?.count, bot?.count])).toEqual([
    ['S-BLOCK1', 2, 1],
    ['S-BLOCK2', undefined, 1],
    ['S-CONE', 1, 1],
    ['S-TREE', undefined, 1],
  ]);
});
