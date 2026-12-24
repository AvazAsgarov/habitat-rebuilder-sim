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
    [['left-front-chain'], 'The left front chain is off. T repairs it.'],
    [['right-rear-chain'], 'The right rear chain is off. T repairs it.'],
    [['hand'], 'The hand is broken. T repairs it.'],
    [['left-rear-chain', 'hand'], 'The left rear chain and the hand are broken. T repairs them.'],
    [['right-rear-chain', 'left-rear-chain'], '2 chains are off. T repairs them.'],
    [
      ['hand', 'left-front-chain', 'left-rear-chain', 'right-rear-chain'],
      '3 chains and the hand are broken. T repairs them.',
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
    [1, ['left-rear-chain'], '1 hard hit. The robot needs a tighter chain.'],
    [3, ['left-rear-chain', 'left-rear-chain'], '3 hard hits. The robot needs a tighter chain.'],
    [
      5,
      ['left-front-chain', 'hand', 'left-rear-chain', 'hand'],
      '5 hard hits. The robot needs 2 new servos and 2 tighter chains.',
    ],
  ] as const)('%i hits and %s', (hardHits, worn, words) => {
    expect(hitsLine({ hardHits, worn })).toBe(words);
  });
});
