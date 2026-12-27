import { describe, expect, test } from 'vitest';
import { begin, lessonOf, tableOf, type TableRow, type Tournament } from './index';
import { BOOK, OWN, playAll, playNext } from './testing';

const day = begin(2027, OWN, BOOK);
const own = (table: readonly TableRow[]): TableRow => table.find(({ rival }) => rival === null)!;

/** The others scored this in every match, and the rivals of the player as well. */
const flat = (rounds: Tournament['rounds'], points: number): Tournament['rounds'] =>
  rounds.map((round) => ({
    ...round,
    others: round.others.map(
      ([one, other]) =>
        [
          { ...one, points },
          { ...other, points },
        ] as const,
    ),
    result: round.result && { ...round.result, rivalPoints: points },
  }));

describe('the table', () => {
  test('has all six teams, and nothing in it before the first match', () => {
    const table = tableOf(day);
    expect(table).toHaveLength(6);
    for (const row of table) {
      expect(row).toMatchObject({ place: 1, points: [], sum: 0, average: 0, best: 0 });
    }
  });

  test('after every round each team has played as often as the player', () => {
    let now = day;
    for (let round = 1; round <= 5; round++) {
      now = playNext(now, { points: 100, rivalPoints: 70 });
      expect(tableOf(now).map(({ points }) => points.length)).toEqual(Array(6).fill(round));
    }
  });

  test('adds up what each team had against the player and against the others', () => {
    const now = playNext(playNext(day, { points: 300, rivalPoints: 110 }), {
      points: -100,
      rivalPoints: 250,
    });
    expect(own(tableOf(now))).toMatchObject({
      points: [300, -100],
      sum: 200,
      average: 100,
      best: 300,
    });
    const [first, second] = now.rounds;
    const row = tableOf(now).find(({ rival }) => rival?.id === first!.rival)!;
    const later = second!.others.flat().find(({ team }) => team === first!.rival)!.points;
    expect(row.points).toEqual([110, later]);
    expect(row.sum).toBe(110 + later);
  });

  test('the highest sum is in front', () => {
    const sums = tableOf(playAll(day, [140, 280, 0, 90, 20])).map(({ sum }) => sum);
    expect(sums).toEqual([...sums].sort((a, b) => b - a));
  });

  test('teams with the same sum share a place, and the next one is left out', () => {
    const now = playNext(day, { points: 200 });
    const rounds = flat(now.rounds, 100).map((round) => ({
      ...round,
      others: round.others.map(([one, other], i) =>
        i === 0 ? ([{ ...one, points: 200 }, other] as const) : ([one, other] as const),
      ),
    }));
    expect(tableOf({ ...now, rounds }).map(({ place }) => place)).toEqual([1, 1, 3, 3, 3, 3]);
  });

  test('only negative points: the smallest loss is in front', () => {
    const now = playAll(day, [-50, -300, -20, -600, -100]);
    const table = tableOf({ ...now, rounds: flat(now.rounds, -400) });
    expect(own(table)).toMatchObject({ place: 1, sum: -1070, average: -214, best: -20 });
    expect(table.slice(1).every(({ place, best }) => place === 2 && best === -400)).toBe(true);
  });
});

describe('the lesson', () => {
  test('there is none before the first match', () => {
    expect(lessonOf(day)).toBeNull();
  });

  test('says how far the matches lie apart and what the worst one cost', () => {
    expect(lessonOf(playAll(day, [280, 300, -300, 290, 280]))).toMatchObject({
      ...{ lowest: -300, highest: 300, average: 170, withoutWorst: 287.5 },
    });
    expect(lessonOf(playAll(day, [-100]))).toMatchObject({ average: -100, withoutWorst: -100 });
  });

  test('adds up what each rule cost over the day', () => {
    let now = playNext(day, { points: 0, penalties: { 'P-CARRY': 1, 'P-LOOSE': 1 } });
    now = playNext(now, { points: 0, penalties: { 'P-LOOSE': 3 } });
    expect(lessonOf(now)!.costliest).toEqual({ rule: 'P-CARRY', points: -300, matches: 1 });
    now = playNext(now, { points: 0, penalties: { 'P-LOOSE': 3 } });
    expect(lessonOf(now)!.costliest).toEqual({ rule: 'P-LOOSE', points: -350, matches: 3 });
    expect(lessonOf(playAll(day, [10, 20]))!.costliest).toBeNull();
  });
});
