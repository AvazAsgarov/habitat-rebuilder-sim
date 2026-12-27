import { expect, test } from 'vitest';
import { rivalOf, tableOf } from '../../../src/modes/tournament';
import { dayAfter } from './day';
import { LOST, MATCH } from './games';

const placeOf = (matches: number, id: string | null): number =>
  tableOf(dayAfter(matches)).find(({ rival }) => (rival?.id ?? null) === id)!.place;

test('the fourth match brings the player up, and the last one is against the other team at the top', () => {
  const last = MATCH.round!.rival;
  expect(placeOf(4, null)).toBeLessThan(placeOf(3, null));
  expect(Math.max(placeOf(4, null), placeOf(4, last))).toBeLessThanOrEqual(2);
});

test('the team that wins the first match of the trailer is the one to beat in the last', () => {
  const { robotId, skill } = rivalOf(MATCH.round!.rival)!;
  expect(LOST.foe).toEqual({ robot: robotId, skill });
});
