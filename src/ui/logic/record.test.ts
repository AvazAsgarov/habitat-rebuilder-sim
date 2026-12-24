import { expect, test } from 'vitest';
import type { SavedOpponent, SavedResult } from '../../progress/types';
import { duelLine, recordAgainst } from './record';

const played = (total: number, opponent?: Partial<SavedOpponent>): SavedResult => ({
  ...{ date: '2027-01-02T10:00:00Z', modeId: 'x', robotId: 'y', level: 'easy', treeValue: 140 },
  ...{ seconds: 180, total, earned: total, penalties: 0, trees: 0 },
  ...(opponent && { opponent: { robotId: 'z', skill: 'rookie', total: 100, ...opponent } }),
});

test('only matches against this level count, and a draw is not a win', () => {
  const results = [
    played(500),
    played(101, {}),
    played(100, {}),
    played(-20, {}),
    played(300, { skill: 'champion' }),
  ];
  expect(recordAgainst(results, 'rookie')).toEqual({ played: 3, won: 1 });
  expect(recordAgainst(results, 'champion')).toEqual({ played: 1, won: 1 });
  expect(recordAgainst(results, 'regular')).toEqual({ played: 0, won: 0 });
});

test('a line of the list says who won', () => {
  expect(duelLine(330, 190, 'Rookie')).toBe('Beat Rookie, 330 to 190');
  expect(duelLine(-50, 0, 'Rookie')).toBe('Lost to Rookie, \u221250 to 0');
  expect(duelLine(140, 140, 'Rookie')).toBe('Draw with Rookie');
});
