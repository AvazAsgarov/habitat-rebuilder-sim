import { describe, expect, test } from 'vitest';
import { MATCH_BOOK, matchesOf } from './match-book';
import {
  add,
  begin,
  isPlayable,
  nextMatch,
  rivalOf,
  start,
  tableOf,
  type Tournament,
} from './index';
import { RIVALS, strengthOf } from './rivals';
import { BOOK, endingOf, OWN, playAll, playNext } from './testing';

const SEEDS = Array.from({ length: 200 }, (_, seed) => seed * 7919);
const rivalsOf = ({ rounds }: Tournament) => rounds.map(({ rival }) => rivalOf(rival)!);

describe('the draw', () => {
  test('the same seed brings the same teams, nurseries and table', () => {
    const [one, other] = [1, 2].map(() => playAll(begin(2027, OWN, BOOK), [140, -50, 0]));
    expect(other).toEqual(one);
    expect(nextMatch(other!)).toEqual(nextMatch(one!));
    expect(tableOf(other!)).toEqual(tableOf(one!));
  });

  test('five different teams come, and each is stronger than the one before', () => {
    for (const seed of SEEDS) {
      const rivals = rivalsOf(begin(seed, OWN, BOOK));
      expect(new Set(rivals).size).toBe(5);
      const strengths = rivals.map(strengthOf);
      expect(strengths).toEqual([...strengths].sort((a, b) => a - b));
      expect(rivals[0]!.skill).toBe('rookie');
    }
  });

  test('every team comes to some tournament', () => {
    const seen = new Set(SEEDS.flatMap((seed) => rivalsOf(begin(seed, OWN, BOOK))));
    expect(seen.size).toBe(RIVALS.length);
  });

  test('in every round each team plays once, and in five rounds everybody meets everybody', () => {
    for (const seed of SEEDS.slice(0, 20)) {
      const { rounds } = begin(seed, OWN, BOOK);
      const teams = rounds.map(({ rival }) => rival).sort();
      const pairs = rounds.flatMap(({ others }) =>
        others.map((two) => two.map(({ team }) => team)),
      );
      for (const { rival, others } of rounds) {
        const playing = [rival, ...others.flat().map(({ team }) => team)];
        expect(playing.sort()).toEqual(teams);
      }
      expect(new Set(pairs.map((pair) => pair.sort().join())).size).toBe(10);
    }
  });

  test('no two starts of a tournament have the same nursery', () => {
    let day = begin(7, OWN, BOOK);
    const seeds: number[] = [];
    while (nextMatch(day)) {
      for (let left = 0; left < 4; left++) {
        seeds.push(nextMatch(day)!.seed);
        day = start(day);
      }
      seeds.push(nextMatch(day)!.seed);
      day = playNext(day, { points: 0 });
    }
    expect(new Set(seeds).size).toBe(25);
    expect(seeds.every((seed) => Number.isInteger(seed) && seed >= 0 && seed < 2 ** 32)).toBe(true);
  });
});

describe('the other teams', () => {
  const others = ({ rounds }: Tournament) => rounds.flatMap((round) => round.others);

  test('every number of theirs comes from a match in the book', () => {
    for (const seed of SEEDS) {
      for (const [one, other] of others(begin(seed, OWN))) {
        const booked = matchesOf(MATCH_BOOK, one.team, other.team);
        expect(booked.map(({ points }) => points)).toContainEqual([one.points, other.points]);
      }
    }
  });

  test('the seed picks from all matches of two teams', () => {
    const picked = new Set(
      SEEDS.flatMap((seed) =>
        others(begin(seed, OWN, BOOK)).map(([{ points }]) => Math.abs(points)),
      ),
    );
    // Only one champion comes, so the three of them never meet each other.
    expect(picked.size).toBe(BOOK.matches.length - 6);
  });

  test('a tree of 90 points is worth 90 for them, too', () => {
    const [usual, poster] = ([140, 90] as const).map((treeValue) =>
      others(begin(3, { ...OWN, treeValue }, BOOK)),
    );
    for (const [i, [one, other]] of usual!.entries()) {
      const isTurned = one.points < 0;
      expect(poster![i]).toEqual([
        { ...one, points: one.points - 50 * (isTurned ? 1 : 2) },
        { ...other, points: other.points - 50 * (isTurned ? 2 : 1) },
      ]);
    }
  });

  test('the book is about the teams of today, and has every pair as often', () => {
    const teams = RIVALS.map(({ id, robotId, skill }) => ({ id, robotId, skill }));
    expect(MATCH_BOOK.teams, 'Run `npm run measure:tournament` after a change').toEqual(teams);
    const counts = RIVALS.flatMap(({ id }, i) =>
      RIVALS.slice(i + 1).map((other) => matchesOf(MATCH_BOOK, id, other.id).length),
    );
    expect(Math.min(...counts)).toBeGreaterThan(0);
    expect(new Set(counts).size).toBe(1);
  });
});

describe('a day', () => {
  const day = begin(2027, OWN, BOOK);

  test('goes from match to match until all five are played', () => {
    const indexes: number[] = [];
    let now = day;
    for (let next = nextMatch(now); next; next = nextMatch(now)) {
      indexes.push(next.index);
      now = playNext(now, { points: 10 });
    }
    expect(indexes).toEqual([0, 1, 2, 3, 4]);
    expect(start(now)).toBe(now);
  });

  test('keeps points, trees and what each rule cost', () => {
    const penalties = { 'P-LOOSE': 2, 'P-HIT': 1 };
    const { rounds } = playNext(day, { points: -200, rivalPoints: 150, penalties });
    expect(rounds[0]!.result).toEqual({
      ...{ points: -200, trees: 0, rivalPoints: 150 },
      costs: { 'P-LOOSE': -100, 'P-HIT': -100 },
    });
  });

  test('a match that was left waits with other pieces', () => {
    const left = start(day);
    expect(nextMatch(left)!.index).toBe(0);
    expect(nextMatch(left)!.rival).toBe(nextMatch(day)!.rival);
    expect(nextMatch(left)!.seed).not.toBe(nextMatch(day)!.seed);
    expect(left.rounds[0]!.starts).toBe(1);
  });

  test('a match that was stopped early does not count', () => {
    const begun = start(day);
    expect(add(begun, endingOf(day, { points: 500, seconds: 179.9 }))).toBe(begun);
  });

  test('a result counts once, and the first one of two tabs stays', () => {
    const [one, other] = [start(day), start(start(day))];
    const first = endingOf(day, { points: 100 });
    const second = endingOf(one, { points: 300 });
    const played = add(other, first);
    expect(played.rounds[0]!.result!.points).toBe(100);
    expect(add(played, second)).toBe(played);
    expect(add(played, first)).toBe(played);
    // The other way round the second one was faster.
    expect(add(add(other, second), first).rounds[0]!.result!.points).toBe(300);
  });

  test('a result of another tournament does not count', () => {
    const begun = start(begin(1, OWN, BOOK));
    expect(add(begun, endingOf(day, { points: 100 }))).toBe(begun);
  });

  test('cannot go on with a team that nobody knows any more', () => {
    expect(isPlayable(day)).toBe(true);
    const [first, ...rounds] = day.rounds;
    expect(isPlayable({ ...day, rounds: [{ ...first!, rival: 'bamboo' }, ...rounds] })).toBe(false);
  });
});
