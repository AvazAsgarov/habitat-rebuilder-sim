import { expect, test } from 'vitest';
import type { SavedOpponent, SavedResult } from '../../progress/types';
import { duelLine, friendsLine, recordAgainst } from './record';

const played = (total: number, opponent?: Partial<SavedOpponent>, seconds = 180): SavedResult => ({
  ...{ date: '2027-01-02T10:00:00Z', modeId: 'x', robotId: 'y', level: 'easy' },
  ...{ pace: 'calm', treeValue: 140, seconds, total, earned: total, penalties: 0, trees: 0 },
  ...(opponent && { opponent: { robotId: 'z', skill: 'rookie', total: 100, ...opponent } }),
});

test('only whole matches against this level count, and a draw is not a win', () => {
  const results = [
    played(500),
    played(101, {}),
    played(100, {}),
    played(-20, {}),
    played(300, { skill: 'champion' }),
    // Ended after 13 seconds, 10 points ahead.
    played(110, {}, 13),
    played(110, { skill: 'regular' }, 13),
    // Won, but by two people together.
    { ...played(900, {}), crew: true } as const,
  ];
  expect(recordAgainst(results, 'rookie')).toEqual({ played: 3, won: 1 });
  expect(recordAgainst(results, 'champion')).toEqual({ played: 1, won: 1 });
  expect(recordAgainst(results, 'regular')).toEqual({ played: 0, won: 0 });
});

test('a line of the list says who won, but only after a whole match', () => {
  const line = (total: number, bot: number, seconds = 180) =>
    duelLine({ total, seconds, opponent: { robotId: 'z', skill: 'rookie', total: bot } }, 'Rookie');
  expect(line(330, 190)).toBe('Beat Rookie, 330 to 190');
  expect(line(-50, 0)).toBe('Lost to Rookie, \u221250 to 0');
  expect(line(140, 140)).toBe('Draw with Rookie');
  expect(line(10, 0, 13)).toBe('Stopped early against Rookie');
});

test('a match of two friends names the winner first', () => {
  const line = (blue: number, red: number, seconds = 180) =>
    friendsLine({ total: blue, seconds, opponent: { robotId: 'z', total: red } });
  expect(line(330, 190)).toBe('Blue beat Red');
  expect(line(-50, 0)).toBe('Red beat Blue');
  expect(line(140, 140)).toBe('A draw');
  expect(line(10, 0, 13)).toBe('Stopped early');
});
