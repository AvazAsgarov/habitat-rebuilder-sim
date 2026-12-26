import { describe, expect, test } from 'vitest';
import { getMode, MODES } from '../../modes';
import type { MatchResult } from '../../modes/types';
import {
  isOpenAfter,
  pathOf,
  proves,
  SKILLS,
  type Evidence,
  type SavedResult,
} from '../../progress';
import { EDITION } from '../../replay';
import { ROBOTS } from '../../robots';
import { MATCH_SECONDS } from '../../spec/rules';
import { whatIsMissing } from './missing';
import { side, trees, type Counts } from './testing';

const ADVICE = { title: 'Try for 2 trees', text: 'You finished 1 tree.' };

interface Played {
  readonly counts?: Counts;
  readonly seconds?: number;
  readonly rewinds?: number;
  /** Points of the bot. */
  readonly bot?: number;
  readonly runs?: Evidence['runs'];
}

/** The match that was played for a step, and what the page says about it. */
function play(
  id: string,
  { counts = {}, seconds = MATCH_SECONDS, rewinds = 0, bot, runs = [] }: Played = {},
) {
  const skill = SKILLS.find((one) => one.id === id)!;
  const { score, log } = side('blue', counts);
  const about = { robotId: ROBOTS[0]!.id, level: 'easy', pace: 'full', treeValue: 140 } as const;
  const start = { results: [], runs, steps: [] };
  const { modeId } = pathOf(start).find((step) => step.skill === skill)!;
  const drill = getMode(modeId).drill && { drill: { value: 99, stars: 0 as const } };
  const against = bot !== undefined && {
    opponent: { robotId: about.robotId, skill: skill.bot ?? 'rookie', total: bot },
  };
  const saved: SavedResult = {
    ...{ date: '2027-01-02T10:00:00.000Z', modeId, ...about, seconds, ...drill, ...against },
    ...{ total: score.total, earned: score.earned, trees: score.trees },
    penalties: score.endPenalties + score.playPenalties,
    ...(rewinds > 0 && { rewinds }),
  };
  const played = { modeId, ...about, team: 'blue', seed: 1, seconds, rewinds } as const;
  const result: MatchResult = { ...played, score, log };
  const step = pathOf({ ...start, results: [saved] }).find((one) => one.skill === skill)!;
  return {
    step,
    isProof: proves(saved, skill),
    ...whatIsMissing(step, { result, saved, advice: ADVICE }, MODES),
  };
}

describe('a match without a penalty', () => {
  const missing = (played: Played) => play('clean-match', played).text;

  test('that was ended after the tree, as the first step taught it', () => {
    expect(missing({ counts: trees(1), seconds: 39 })).toBe('It ended 2:21 too early.');
  });

  test('in which something still lay loose', () => {
    expect(missing({ counts: trees(1, { 'P-LOOSE': 2 }) })).toBe('Penalty: Loose piece.');
    expect(missing({ counts: trees(1, { 'P-LOOSE': 1 }), seconds: 39 })).toBe(
      'It ended 2:21 too early. Penalty: Loose piece.',
    );
  });

  test('without a tree, or with penalties during play', () => {
    expect(missing({})).toBe('No finished tree: two blocks and a cone on top.');
    expect(missing({ counts: trees(1, { 'P-CROSS': 1, 'P-WALL': 1 }) })).toBe(
      'Penalties: Crossing the border, Touching the wall.',
    );
  });
});

test('a piece over the bumper, a block, a tree, three trees', () => {
  expect(play('bumper').text).toBe('No piece came over the bumper.');
  expect(play('first-block')).toMatchObject({
    title: 'Not yet: Place a block',
    text: 'No block stands flat in a container.',
  });
  expect(play('first-tree').text).toBe('No finished tree: two blocks and a cone on top.');
  expect(play('three-trees', { counts: trees(2) }).text).toBe('You finished 2 of 3 trees.');
});

test('a match against a bot, with what to do for more points', () => {
  const missing = (played: Played) => play('beat-regular', played).text;
  expect(missing({ counts: trees(1), bot: 260 })).toBe('Regular had 120 more. Try for 2 trees.');
  expect(missing({ counts: trees(1), bot: 140 })).toBe('A draw is not enough. Try for 2 trees.');
  // In half a match nobody has lost yet.
  expect(missing({ bot: 260, seconds: 60 })).toBe('It ended 2:00 too early.');
});

test('a match in which the driver went back, with what else was missing', () => {
  const back = 'It counts only without going back.';
  const three = (played: Played) => play('three-trees', { rewinds: 1, ...played }).text;
  expect(three({ counts: trees(3) })).toBe(back);
  expect(three({ counts: trees(2) })).toBe(`${back} You finished 2 of 3 trees.`);
  // The display has asked for a new match, so nobody is blamed for ending this one.
  expect(play('clean-match', { rewinds: 1, seconds: 39, counts: trees(1) }).text).toBe(back);
  // A first tree counts all the same, so going back is not what was missing.
  expect(play('first-tree', { rewinds: 1 }).text).toBe(
    'No finished tree: two blocks and a cone on top.',
  );
});

test('stars: the ones of this drill first, then the drills that are left', () => {
  expect(play('no-touch').text).toMatch(/^1 star: \d+ mm or more\.$/);
  expect(play('rival').text).toBe('1 star: Beat the rival.');
  const best = (modeId: string) => ({
    ...{ modeId, robotId: ROBOTS[0]!.id, pace: 'full', level: 'easy', value: 11, better: 'lower' },
    ...{
      stars: 2,
      mostStars: 2,
      date: '2027-01-02T10:00:00.000Z',
      version: '0.4.0',
      edition: EDITION,
    },
  });
  const runs = [best('ramp-run')] as Evidence['runs'];
  expect(play('two-stars').text).toMatch(/^2 stars: \d+\.\d s or less\.$/);
  // Started in the first drill that is left.
  expect(play('two-stars', { runs }).text).toMatch(/^2 stars: \d+ mm or more\.$/);
});

test.each(
  SKILLS.flatMap((skill) => [
    { title: skill.title, skill, rewinds: 0 },
    { title: skill.title, skill, rewinds: 2 },
  ]),
)('whoever played for "$title" in vain reads why, after $rewinds rewinds', ({ skill, rewinds }) => {
  for (const counts of [{}, trees(1), trees(2), trees(3), trees(3, { 'P-LOOSE': 1, 'P-HIT': 1 })]) {
    for (const seconds of [40, MATCH_SECONDS]) {
      const bot = skill.target.kind === 'win' ? 280 : undefined;
      const { isProof, title, text } = play(skill.id, { counts, seconds, rewinds, bot });
      expect(title).toBe(`Not yet: ${skill.title}`);
      // Never silent about a step that is open, and nothing to say about one that is done.
      expect(text === '', `${seconds} s, ${JSON.stringify(counts)}: ${text}`).toBe(isProof);
      // The display has said it during the match, with the same rule.
      const wentBack = text.includes('without going back');
      expect(wentBack).toBe(!isOpenAfter(skill, rewinds));
      expect(text).not.toMatch(/undefined|null|NaN/);
      expect(text.length).toBeLessThan(100);
    }
  }
});
