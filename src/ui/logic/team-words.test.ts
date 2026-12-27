import { expect, test } from 'vitest';
import { hitWarning, leadTitle, lossTitle, reasonFor, SIDE_NAMES, withName } from './team-words';

test('a tree that falls has words, and a loose piece has its counter instead', () => {
  expect(lossTitle('S-TREE')).toBe('Your tree fell');
  expect(lossTitle('P-LOOSE')).toBeNull();
  expect(lossTitle('S-TREE', 'bot')).toBe('The bot\u2019s tree fell');
  expect(leadTitle('bot')).toBe('The bot takes the lead');
});

test('in a tournament the bot has the name of its team', () => {
  const named = (text: string): string => withName(text, 'Cedar');
  expect(named(SIDE_NAMES.bot)).toBe('Cedar');
  expect(named(leadTitle('bot'))).toBe('Cedar takes the lead');
  expect(named(lossTitle('S-TREE', 'bot')!)).toBe('Cedar\u2019s tree fell');
  expect(named(reasonFor('P-HIT', 'bot'))).toBe('Cedar ran into your robot or pushed it away.');
  expect(named('You 0, bot 20.')).toBe('You 0, Cedar 20.');
  expect(named('Class Bot Plus')).toBe('Class Bot Plus');
  expect(withName(leadTitle('bot'), null)).toBe('The bot takes the lead');
});

test('the warning about disqualification starts with the second hit, for either robot', () => {
  for (const side of ['you', 'bot'] as const) {
    expect(hitWarning('P-HIT', 1, side)).toBeNull();
    expect(hitWarning('P-HIT', 2, side)).toContain('disqualify');
    expect(hitWarning('P-HIT', 5, side)).toContain('disqualify');
    expect(hitWarning('P-CROSS', 4, side)).toBeNull();
  }
});
