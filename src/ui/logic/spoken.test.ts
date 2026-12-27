import { expect, test } from 'vitest';
import type { Moment, Scores } from '../../modes/types';
import type { TeamScore } from '../../rules/types';
import { spokenWords } from './spoken';

const total = (points: number): TeamScore => ({ total: points }) as TeamScore;
const SCORES: Scores = { blue: total(-50), red: total(90) };
const moment = (kind: Moment['kind'], team: Moment['team'], points = 0): Moment => ({
  ...{ kind, team, points, rule: null, at: null, pieces: [], time: 60, since: 60 },
});

const alone = (team: Moment['team']) => ({ team, isFriends: false });

test('the lead and the last seconds come with both scores, from the player\u2019s side', () => {
  expect(spokenWords(moment('lead', 'red'), SCORES, alone('blue'))).toBe(
    'The bot takes the lead. You \u221250, bot 90.',
  );
  expect(spokenWords(moment('lead', 'red'), SCORES, alone('red'))).toBe(
    'You take the lead. You 90, bot \u221250.',
  );
  expect(spokenWords(moment('last-seconds', 'blue'), SCORES, alone('blue'))).toBe(
    '30 seconds left. You \u221250, bot 90.',
  );
});

test('points are spoken for the player only, and penalties never twice', () => {
  expect(spokenWords(moment('gain', 'blue', 30), SCORES, alone('blue'))).toBe(
    '+30. You have \u221250.',
  );
  expect(spokenWords(moment('gain', 'red', 30), SCORES, alone('blue'))).toBeNull();
  expect(spokenWords(moment('penalty', 'blue', -50), SCORES, alone('blue'))).toBeNull();
});

test('without another robot only the own points are spoken', () => {
  const words = (one: Moment) => spokenWords(one, { blue: total(50) }, alone('blue'));
  expect(words(moment('gain', 'blue', 20))).toBe('+20. You have 50.');
  expect(words(moment('last-seconds', 'blue'))).toBe('30 seconds left. You have 50.');
});

test('two friends hear both teams by their colour', () => {
  const words = (one: Moment) => spokenWords(one, SCORES, { team: 'blue', isFriends: true });
  expect(words(moment('lead', 'red'))).toBe('Red takes the lead. Blue \u221250, Red 90.');
  expect(words(moment('last-seconds', 'blue'))).toBe('30 seconds left. Blue \u221250, Red 90.');
  expect(words(moment('gain', 'red', 30))).toBe('Red +30, now 90.');
  expect(words(moment('gain', 'blue', 30))).toBe('Blue +30, now \u221250.');
});
