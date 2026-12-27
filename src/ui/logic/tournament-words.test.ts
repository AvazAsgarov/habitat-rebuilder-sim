import { expect, test } from 'vitest';
import { getMode } from '../../modes';
import {
  begin,
  lessonOf,
  start,
  tableOf,
  type Lesson,
  type TableRow,
} from '../../modes/tournament';
import { RIVALS } from '../../modes/tournament/rivals';
import { BOOK, OWN, playAll, playNext } from '../../modes/tournament/testing';
import { RULES, type PenaltyId } from '../../spec/rules';
import { EMBLEMS } from './emblems';
import {
  dayAdvice,
  dayNote,
  endingOf,
  leftLine,
  matchName,
  placeLine,
  placeName,
  stakes,
  steadyLines,
  trainingFor,
  winsLine,
} from './tournament-words';

const day = begin(2027, OWN, BOOK);
const lesson = (...points: number[]): Lesson => lessonOf(playAll(day, points))!;

test('every team has its tree', () => {
  expect(Object.keys(EMBLEMS)).toEqual(RIVALS.map(({ id }) => id));
});

test('places', () => {
  expect([1, 2, 3, 4, 5, 6].map(placeName)).toEqual(['1st', '2nd', '3rd', '4th', '5th', '6th']);
  expect(placeLine(tableOf(day))).toBe('Shared 1st of 6');
  // The others have at least 1000 points a match in this book.
  expect(placeLine(tableOf(playAll(day, [9999, 9999, 9999, 9999, 9999])))).toBe('1st of 6');
});

test('a match is won, lost or a draw, also below zero', () => {
  const ending = (points: number, rivalPoints: number): string =>
    endingOf({ points, rivalPoints, trees: 0, costs: {} });
  expect([ending(10, -50), ending(-60, -50), ending(-50, -50)]).toEqual(['Won', 'Lost', 'Draw']);
});

test('every match has its number, and the last one is called so', () => {
  expect(matchName({ index: 0, of: 5 })).toBe('Match 1 of 5');
  expect(matchName({ index: 3, of: 5 })).toBe('Match 4 of 5');
  expect(matchName({ index: 4, of: 5 })).toBe('Last match');
});

test('the home screen says where it stands', () => {
  expect(dayNote(day)).toBe('');
  expect(dayNote(start(day))).toBe('1 of 5');
  expect(dayNote(playAll(day, [1, 2]))).toBe('3 of 5');
  expect(dayNote(playAll(day, [9999, 9999, 9999, 9999, 9999]))).toBe('1st');
});

test('says why most matches won can still mean a low place, and only then', () => {
  const after = (place: number, ...points: number[]): string => {
    const played = playAll(day, points);
    const table = tableOf(played).map((row) => (row.rival ? row : { ...row, place }));
    return winsLine(played, table).replaceAll('\u00a0', ' ');
  };
  // The others get no point against the player here, so every match above zero is won.
  expect(after(5, 10, 10, 10, 10, -10)).toBe('You won 4 of 5, but points decide, not wins.');
  expect(after(4, 10, 10, 10, 0, -10)).toContain('You won 3 of 5');
  expect(after(3, 10, 10, 10, 10, 10)).toBe('');
  expect(after(6, 10, 10, 0, -10, -10)).toBe('');
});

test('before the last match it says who is within reach', () => {
  const after = (...points: number[]): string => stakes(tableOf(playAll(day, points)));
  // The teams of this book stay the same, whatever the player has.
  const teams = tableOf(playAll(day, [0, 0, 0, 0])).filter(({ rival }) => rival);
  const [first, next] = teams as [TableRow, TableRow];
  const worst = teams.at(-1)!;
  expect(after(worst.sum - 30, 0, 0, 0)).toBe(`${worst.rival!.name} is 30 points ahead.`);
  expect(after(9999, 9999, 9999, 9999)).toBe(
    `${first.rival!.name} is ${4 * 9999 - first.sum} points behind.`,
  );
  expect(after(first.sum - 10, 0, 0, 0)).toBe(
    `${first.rival!.name} is 10 points ahead. ${next.rival!.name} is ${first.sum - 10 - next.sum} points behind.`,
  );
  // Whoever shares the place is neither ahead nor behind.
  expect(after(first.sum, 0, 0, 0)).toBe(
    `${next.rival!.name} is ${first.sum - next.sum} points behind.`,
  );
});

test('says how often a match was left', () => {
  expect(leftLine(playNext(day, { points: 0 }))).toBe('');
  expect(leftLine(start(day))).toContain('left a match once');
  expect(leftLine(start(playNext(start(day), { points: 0 })))).toContain('twice');
  expect(leftLine(start(start(start(day))))).toContain('3 times');
});

test('the advice is about the rule that cost most, or about one more tree when that brings more', () => {
  const now = playNext(playNext(day, { points: 0, penalties: { 'P-LOOSE': 2 } }), {
    ...{ points: 0, penalties: { 'P-LOOSE': 1, 'P-WALL': 2 } },
  });
  expect(dayAdvice(lessonOf(now)!, 140)).toEqual({
    title: 'Leave no loose piece behind',
    text: `It cost you 150 points in 2 matches. ${RULES['P-LOOSE'].tip}`,
  });
  // Lost by 440 points, and only 20 of them were a penalty.
  const lost = lessonOf(
    playNext(day, { points: 130, rivalPoints: 570, penalties: { 'P-WALL': 1 } }),
  )!;
  const tree = 'Two blocks and a cone on top: 140 points.';
  expect(dayAdvice(lost, 140)).toEqual({ title: 'Build one more tree', text: tree });
  expect(dayAdvice(lost, 140, true)).toEqual({ title: 'Next time: one more tree', text: tree });
  expect(trainingFor(lost, 140, false)).toBe('nursery-rush');
  expect(dayAdvice(lesson(140), 140, true).text).toBe(`No penalty all day. ${tree}`);
  expect(dayAdvice(lesson(0), 140).title).toBe('Place one block first');
  // Without any points a small penalty is still more than the first block.
  const below = lessonOf(playNext(day, { points: -20, penalties: { 'P-WALL': 1 } }))!;
  expect(dayAdvice(below, 140).title).toBe('Keep the pieces off the wall');
});

test('says how steady the matches were', () => {
  expect(steadyLines(lesson(280, 300, -300, 290, 280))).toEqual([
    'Your matches brought \u2212300 to 300.',
    'Without your worst match the average would be 288, not 170.',
  ]);
  expect(steadyLines(lesson(-50, -50))).toEqual(['Every match brought \u221250.']);
  expect(steadyLines(lesson(140, 141, 141))).toHaveLength(1);
});

test('there is something to train against every penalty, and a crew trains together', () => {
  const costing = (rule: PenaltyId): Lesson => ({
    ...lesson(10),
    costliest: { rule, points: -140, matches: 1 },
  });
  const rules = Object.keys(RULES).filter((id) => id.startsWith('P-')) as PenaltyId[];
  for (const rule of rules) {
    expect(getMode(trainingFor(costing(rule), 140, false)).opponent).not.toBe('friend');
    expect(trainingFor(costing(rule), 140, true)).toBe('free-practice');
  }
  for (const rule of ['P-LOOSE', 'P-HELD'] as const) {
    expect(trainingFor(costing(rule), 140, false)).toBe('last-seconds');
  }
  expect(getMode(trainingFor(lesson(140), 140, false)).drill).toBeDefined();
});
