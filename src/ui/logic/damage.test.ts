import { describe, expect, test } from 'vitest';
import type { Damage } from '../../sim/types';
import { damageNow, hitsLine } from './damage';

const damage = (change: Partial<Damage>): Damage => ({
  ...{ hardHits: 0, hitAgo: null, broken: [], worn: [] },
  ...change,
});

describe('during the match', () => {
  test('nothing is said about a robot that is well, or in a match without breakdowns', () => {
    expect(damageNow(damage({}))).toBe('');
    expect(damageNow(undefined)).toBe('');
  });

  test('a hard hit is said once, for two seconds', () => {
    expect(damageNow(damage({ hardHits: 1, hitAgo: 0 }))).toBe('That was hard.');
    expect(damageNow(damage({ hardHits: 1, hitAgo: 1.9 }))).toBe('That was hard.');
    expect(damageNow(damage({ hardHits: 1, hitAgo: 2.1 }))).toBe('');
  });

  test.each([
    [['left-chain'], 'The left chain is off. T repairs it for 50 points.'],
    [['right-chain'], 'The right chain is off. T repairs it for 50 points.'],
    [['hand'], 'The hand is broken. T repairs it for 50 points.'],
    [
      ['left-chain', 'hand'],
      'The left chain and the hand are broken. T repairs them for 50 points.',
    ],
    [['right-chain', 'left-chain'], 'Both chains are off. T repairs them for 50 points.'],
    [
      ['hand', 'left-chain', 'right-chain'],
      'Both chains and the hand are broken. T repairs them for 50 points.',
    ],
  ] as const)('%s', (broken, words) => {
    expect(damageNow(damage({ hardHits: 1, hitAgo: 0, broken, worn: broken }))).toBe(words);
  });
});

describe('after the match', () => {
  test.each([
    [0, [], 'No hard hits. Ready for the next match.'],
    [1, [], '1 hard hit. Nothing broke.'],
    [2, ['hand'], '2 hard hits. The robot needs a new servo.'],
    [1, ['left-chain'], '1 hard hit. The robot needs a tighter chain.'],
    [3, ['left-chain', 'left-chain'], '3 hard hits. The robot needs a tighter chain.'],
    [
      5,
      ['left-chain', 'hand', 'right-chain', 'hand'],
      '5 hard hits. The robot needs 2 new servos and 2 tighter chains.',
    ],
  ] as const)('%i hits and %s', (hardHits, worn, words) => {
    expect(hitsLine({ hardHits, worn })).toBe(words);
  });
});
