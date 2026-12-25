import { expect, test } from 'vitest';
import type { Moment, Scores } from '../../modes/types';
import type { TeamScore } from '../../rules/types';
import { spokenWords } from './spoken';

const total = (points: number): TeamScore => ({ total: points }) as TeamScore;
const SCORES: Scores = { blue: total(-50), red: total(90) };
const moment = (kind: Moment['kind'], team: Moment['team'], points = 0): Moment => ({
  ...{ kind, team, points, rule: null, at: null, pieces: [], time: 60, since: 60 },
});

test('the lead and the last seconds come with both scores, from the player\u2019s side', () => {
  expect(spokenWords(moment('lead', 'red'), SCORES, 'blue')).toBe(
    'The bot takes the lead. You \u221250, bot 90.',
  );
  expect(spokenWords(moment('lead', 'red'), SCORES, 'red')).toBe(
    'You take the lead. You 90, bot \u221250.',
  );
  expect(spokenWords(moment('last-seconds', 'blue'), SCORES, 'blue')).toBe(
    '30 seconds left. You \u221250, bot 90.',
  );
});

test('points are spoken for the player only, and penalties never twice', () => {
  expect(spokenWords(moment('gain', 'blue', 30), SCORES, 'blue')).toBe('+30. You have \u221250.');
  expect(spokenWords(moment('gain', 'red', 30), SCORES, 'blue')).toBeNull();
  expect(spokenWords(moment('penalty', 'blue', -50), SCORES, 'blue')).toBeNull();
});
