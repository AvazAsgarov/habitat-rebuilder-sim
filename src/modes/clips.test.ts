import { describe, expect, test } from 'vitest';
import { createRandom } from '../shared/random';
import type { Vec3 } from '../shared/math';
import type { RuleId } from '../spec/rules';
import { TEAMS, type Team } from '../spec/field';
import { biggest, clipsOf, lastMistake, totalAt, type Clip } from './clips';
import { sceneOf } from './judging/scene';
import { REACH_SECONDS } from './rescues';
import type { Moment } from './types';

const WHOLE = { start: 0, end: 183 };

const moment = (since: number, change: Partial<Moment> = {}): Moment => ({
  kind: 'penalty',
  team: 'blue',
  points: -100,
  rule: 'P-HIT',
  at: [0, 0, 0],
  pieces: [],
  // A change of points is news a little later.
  time: since,
  since,
  ...change,
});
const tree = (since: number, change: Partial<Moment> = {}) =>
  moment(since, { kind: 'gain', rule: 'S-TREE', points: 140, time: since + 0.25, ...change });
const fall = (since: number) =>
  moment(since, { kind: 'loss', rule: 'S-TREE', points: -140, time: since + 0.5 });
const block = (since: number, change: Partial<Moment> = {}) =>
  moment(since, { kind: 'gain', rule: 'S-BLOCK2', points: 30, time: since + 0.25, ...change });
const loose = (since: number, at: Vec3 = [0, 0, 0]) =>
  moment(since, { kind: 'loss', rule: 'P-LOOSE', points: -50, at, time: since + 0.5 });
const pickedUp = (since: number, at: Vec3 = [0, 0, 0]) => ({
  ...loose(since, at),
  kind: 'gain' as const,
  points: 50,
});
const rescue = (since: number) => moment(since, { rule: 'P-TOUCH', points: -50 });
const lead = (time: number, team: Moment['team'] = 'blue') =>
  moment(time, { kind: 'lead', team, points: 0, rule: null, at: null });

const brief = (clips: readonly Clip[]) => clips.map(({ kind, rule, time }) => [kind, rule, time]);

describe('what becomes a clip', () => {
  test('penalties, finished trees and trees that fell, but no single blocks', () => {
    const clips = clipsOf([block(10), tree(20), moment(30), fall(40)], WHOLE);
    expect(brief(clips)).toEqual([
      ['tree', 'S-TREE', 20],
      ['penalty', 'P-HIT', 30],
      ['fall', 'S-TREE', 40],
    ]);
  });

  test('a rescue stops when the hands hold the robot, and is still the scene of that mistake', () => {
    const [clip, ...more] = clipsOf([rescue(30), moment(60)], WHOLE);
    expect(clip).toMatchObject({ first: 30, time: 30 + REACH_SECONDS, from: 27 });
    const mistake = { rule: 'P-TOUCH', team: 'blue', time: 30, until: 35 } as const;
    expect(sceneOf(mistake, [clip!, ...more])).toBe(clip);
    expect(sceneOf({ ...mistake, time: 40 }, [clip!, ...more])).toBeNull();
    // Nothing is recorded behind the end.
    expect(clipsOf([rescue(182.9)], WHOLE)[0]!.time).toBe(183);
  });

  test('the last seconds are nothing to look at', () => {
    expect(clipsOf([moment(150, { kind: 'last-seconds', rule: null, points: 0 })], WHOLE)).toEqual(
      [],
    );
  });

  test('a piece that still lies loose is a penalty, one that was picked up is none', () => {
    // The first piece was pushed since, so it is picked up beside the place of the second one.
    const [here, there]: Vec3[] = [
      [1, 0, 0],
      [0, 0, 1],
    ];
    const all = [
      { ...loose(10, here), pieces: [33] },
      { ...loose(20, there), pieces: [32] },
      { ...pickedUp(30, there), pieces: [33] },
    ];
    const [clip, ...more] = clipsOf(all, WHOLE);
    expect(clip).toMatchObject({ rule: 'P-LOOSE', points: -50, time: 20, pieces: [32] });
    expect(more).toEqual([]);
  });

  test('two trees that touch are put right only by the same two', () => {
    const touching = (since: number, pieces: number[]) => ({
      ...loose(since),
      rule: 'P-TREE' as const,
      pieces,
    });
    const apart = { ...touching(30, [4, 9]), kind: 'gain' as const, points: 50 };
    const clips = clipsOf([touching(10, [4, 9]), touching(20, [4, 12]), apart], WHOLE);
    expect(clips.map(({ pieces }) => pieces)).toEqual([[4, 12]]);
  });

  test('a piece picked up in this team does not mend one of the other', () => {
    const red = { ...loose(10), team: 'red' } as const;
    expect(clipsOf([red, pickedUp(20)], WHOLE)).toHaveLength(1);
  });

  test('two pieces that fall off together are one scene with all its points', () => {
    const [one, other] = [
      { ...loose(10), pieces: [4] },
      { ...loose(10.3, [0, 0, 1]), pieces: [7] },
    ];
    const [clip, ...more] = clipsOf([one, other], WHOLE);
    expect(clip).toMatchObject({ rule: 'P-LOOSE', points: -100, count: 2 });
    expect(clip!.pieces).toEqual([4, 7]);
    expect(more).toEqual([]);
  });

  test('a scene of several stops at the last one and begins before the first one', () => {
    // They are told in another order than they were decided.
    const [clip] = clipsOf([loose(10.3), loose(10), loose(10.9)], WHOLE);
    expect(clip).toMatchObject({ count: 3, first: 10, time: 10.9, from: 7, to: 12.9 });
  });

  test('a long row of falling pieces is no endless scene', () => {
    const row = [10, 10.6, 11.2, 11.8].map((since) => loose(since));
    expect(clipsOf(row, WHOLE).map(({ first, time }) => [first, time])).toEqual([
      [10, 10.6],
      [11.2, 11.8],
    ]);
  });

  test('two hits are two scenes, however fast they follow', () => {
    expect(clipsOf([moment(10), moment(10.5)], WHOLE)).toHaveLength(2);
  });
});

describe('a new leader', () => {
  test('belongs to the tree that brought it', () => {
    const clips = clipsOf([tree(10), lead(10.25)], WHOLE);
    expect(clips).toHaveLength(1);
    expect(clips[0]).toMatchObject({ kind: 'tree', leader: 'blue', time: 10 });
  });

  test('belongs to the penalty of the other team', () => {
    const [clip] = clipsOf([moment(10), lead(10, 'red')], WHOLE);
    expect(clip).toMatchObject({ kind: 'penalty', team: 'blue', leader: 'red' });
  });

  test('is a clip of its own after a single block, and stops where the block came to lie', () => {
    const at: Vec3 = [1, 0.1, -2];
    const [clip] = clipsOf([block(10, { at }), lead(10.25)], WHOLE);
    expect(clip).toMatchObject({ kind: 'lead', rule: 'S-BLOCK2', points: 30, time: 10, at });
  });

  test('has no points of its own when the other team lost them', () => {
    const lost = block(10, { kind: 'loss', points: -30 });
    const [clip] = clipsOf([lost, lead(10.25, 'red')], WHOLE);
    expect(clip).toMatchObject({ kind: 'lead', team: 'red', rule: null, points: 0, time: 10 });
  });

  test('without any reason at that moment is still shown', () => {
    expect(brief(clipsOf([lead(10)], WHOLE))).toEqual([['lead', null, 10]]);
  });

  test('by a piece that was picked up does not hide one that falls right after it', () => {
    const all = [
      { ...loose(10), pieces: [7] },
      { ...pickedUp(30), pieces: [7] },
      lead(30.5),
      { ...loose(30.4), pieces: [9] },
    ];
    const clips = clipsOf(all, WHOLE);
    expect(clips).toEqual([
      expect.objectContaining({ kind: 'lead', points: 50, pieces: [7] }),
      expect.objectContaining({ kind: 'penalty', points: -50, pieces: [9] }),
    ]);
  });

  test('is not lost with a loose piece that was picked up later', () => {
    const clips = clipsOf([loose(10), lead(10.5, 'red'), pickedUp(20)], WHOLE);
    expect(clips).toEqual([expect.objectContaining({ kind: 'lead', team: 'red' })]);
  });
});

describe('order and length', () => {
  test('the clips follow the clock, however much each one counted', () => {
    const wall: Partial<Moment> = { rule: 'P-CROSS', points: -50 };
    const all = [
      moment(5, wall),
      moment(10, { rule: 'P-CARRY', points: -300 }),
      moment(25, wall),
      tree(20),
      moment(15, wall),
      fall(30),
    ];
    expect(clipsOf(all, WHOLE).map(({ time }) => time)).toEqual([5, 10, 15, 20, 25, 30]);
  });

  test('a clip shows what came before and after', () => {
    expect(clipsOf([moment(50)], WHOLE)[0]).toMatchObject({ from: 47, time: 50, to: 52 });
  });

  test('it never runs past the recording', () => {
    const [first] = clipsOf([moment(1)], WHOLE);
    const [last] = clipsOf([moment(182.99)], { start: 0, end: 182.98 });
    expect(first).toMatchObject({ from: 0, to: 3 });
    expect(last).toMatchObject({ time: 182.98, to: 182.98 });
  });

  test('what the recording has forgotten cannot be watched', () => {
    const recorded = { start: 60, end: 400 };
    expect(clipsOf([moment(59), moment(61)], recorded)).toEqual([
      expect.objectContaining({ from: 60, time: 61 }),
    ]);
  });
});

describe('the last mistake', () => {
  test('is the latest penalty or lost tree of this team', () => {
    const clips = clipsOf(
      [moment(10), fall(40), tree(50), moment(60, { team: 'red' }), lead(60)],
      WHOLE,
    );
    expect(lastMistake(clips, 'blue')).toMatchObject({ kind: 'fall', time: 40 });
  });

  test('there may be none', () => {
    expect(lastMistake(clipsOf([tree(50)], WHOLE), 'blue')).toBeNull();
  });
});

test('a scene knows whether the rule is clear there', () => {
  const [push, crash, bumper] = clipsOf(
    [moment(10, { byPush: true }), moment(20), moment(30, { rule: 'P-CROSS', onBumper: true })],
    WHOLE,
  );
  expect([push!.byPush, crash!.byPush, bumper!.onBumper]).toEqual([true, undefined, true]);
});

test('what counted most is the biggest change of the score, and the first of several', () => {
  const clips = clipsOf([loose(10), tree(20), fall(30), moment(40)], WHOLE);
  expect(biggest(clips)).toMatchObject({ kind: 'tree', time: 20 });
  expect(biggest([])).toBeNull();
});

test('beside every scene stands the sum of all that was decided until then, for both teams', () => {
  const kinds: readonly (readonly [RuleId, number])[] = [
    ['S-TREE', 140],
    ['S-BLOCK1', 10],
    ['S-BLOCK2', 30],
    ['P-LOOSE', -50],
    ['P-TREE', -20],
    ['P-WALL', -20],
  ];
  for (let seed = 1; seed <= 200; seed++) {
    const random = createRandom(seed);
    const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
    // The true totals from one change to the next. Many follow each other within a second, and the
    // last ones come after the clock of the match has stopped.
    const truth: { since: number; totals: Record<Team, number> }[] = [];
    const totals = { blue: 0, red: 0 };
    const all: Moment[] = [];
    for (let since = 1; since < 183; since += random() < 0.7 ? random() * 0.6 : random() * 20) {
      const [rule, worth] = pick(kinds);
      const team = pick(TEAMS);
      const isPlay = since < 180 && random() < 0.2;
      const points = isPlay ? -100 : random() < 0.7 ? worth : -worth;
      const pieces = [Math.floor(random() * 4)];
      const time = Math.min(180, since + (points > 0 ? 0.25 : 0.5));
      totals[team] += points;
      truth.push({ since, totals: { ...totals } });
      all.push(
        isPlay
          ? moment(since, { team })
          : moment(since, { kind: points > 0 ? 'gain' : 'loss', team, rule, points, pieces, time }),
      );
    }
    all.sort((one, other) => one.time - other.time);
    const clips = clipsOf(all, WHOLE);
    expect(clips.length).toBeGreaterThan(0);
    for (const time of [...clips.map((clip) => clip.time), WHOLE.end]) {
      const right = truth.filter(({ since }) => since <= time).at(-1)!.totals;
      for (const team of TEAMS) expect(totalAt(all, team, time)).toBe(right[team]);
    }
  }
});

test('every event of a match is in exactly one clip, and the points stay the same', () => {
  const rules: readonly [RuleId, number][] = [
    ['P-HIT', -100],
    ['P-CROSS', -50],
    ['P-CARRY', -300],
  ];
  for (let seed = 1; seed <= 200; seed++) {
    const random = createRandom(seed);
    const all: Moment[] = [];
    for (let time = random() * 5; time < 180; time += random() * 12) {
      const [rule, points] = rules[Math.floor(random() * rules.length)]!;
      const team = random() < 0.5 ? 'blue' : 'red';
      const make = [
        () => moment(time, { rule, points, team }),
        () => tree(time, { team }),
        () => ({ ...fall(time), team }) as const,
        () => ({ ...loose(time), team }) as const,
        () => block(time, { team }),
      ];
      all.push(make[Math.floor(random() * make.length)]!());
    }
    const clips = clipsOf(all, WHOLE);
    const events = all.filter(({ rule }) => rule !== 'S-BLOCK2');
    expect(clips.reduce((sum, { count }) => sum + count, 0)).toBe(events.length);
    const sum = (list: readonly { points: number }[]) =>
      list.reduce((all, { points }) => all + points, 0);
    expect(sum(clips)).toBe(sum(events));
    for (const { from, time, to } of clips) {
      expect(from).toBeLessThanOrEqual(time);
      expect(time).toBeLessThanOrEqual(to);
    }
    expect(clipsOf(all, WHOLE)).toEqual(clips);
  }
});
