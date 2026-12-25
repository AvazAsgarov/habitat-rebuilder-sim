import { describe, expect, test } from 'vitest';
import type { Breakable, Damage } from '../../sim/types';
import { damageNow, hitsLine, pullNow, type Driving } from './damage';

const damage = (change: Partial<Damage>): Damage => ({
  ...{ hardHits: 0, hitAgo: null, broken: [], worn: [] },
  ...change,
});

const driving = (change: Partial<Driving> = {}): Driving => ({
  ...{ level: 'medium', pace: 'normal', remaining: 90 },
  ...change,
});
const broke = (broken: readonly Breakable[], hitAgo = 0): Damage =>
  damage({ hardHits: 1, hitAgo, broken, worn: broken });

describe('during the match', () => {
  test('nothing is said about a robot that is well, or in a match without breakdowns', () => {
    expect(damageNow(damage({}), driving())).toBe('');
    expect(damageNow(undefined, driving())).toBe('');
  });

  test('a hard hit is said once, for two seconds', () => {
    const after = (hitAgo: number) => damageNow(damage({ hardHits: 1, hitAgo }), driving());
    expect(after(0)).toBe('That was hard.');
    expect(after(1.9)).toBe('That was hard.');
    expect(after(2.1)).toBe('');
  });

  test.each([
    [['hand'], 'The hand is broken: you cannot build.'],
    [['left-rear-chain', 'hand'], 'The hand is broken and a chain is off: you cannot build.'],
    [
      ['hand', 'left-front-chain', 'right-rear-chain'],
      'The hand is broken and 2 chains are off: you cannot build.',
    ],
    [['left-rear-chain', 'left-front-chain'], 'Both left chains off: the robot only turns left.'],
    [
      ['right-rear-chain', 'left-front-chain', 'right-front-chain'],
      '3 chains off: the robot only turns right.',
    ],
    [
      ['left-rear-chain', 'left-front-chain', 'right-front-chain', 'right-rear-chain'],
      'All chains off: the robot cannot drive.',
    ],
  ] as const)('%s: a repair is worth it, until there is no time to use it', (broken, trouble) => {
    const early = damageNow(broke(broken, 60), driving());
    expect(early).toBe(`${trouble} Press T to repair it, 50 points.`);
    expect(damageNow(broke(broken), driving({ remaining: null }))).toBe(early);
    const late = damageNow(broke(broken), driving({ remaining: 20 }));
    expect(late).toBe(`${trouble} Too late for a repair.`);
    expect(pullNow(broke(broken), driving({ pace: 'full' }))).toBe('');
  });

  test.each(['calm', 'normal'] as const)('at %s speed one chain is hardly missed', (pace) => {
    const say = (hitAgo: number) =>
      damageNow(broke(['left-front-chain'], hitAgo), driving({ pace }));
    const words =
      'Left front chain off. You hardly feel it. Drive on: a repair (T) costs 50 points.';
    expect(say(0)).toBe(words);
    expect(say(9.9)).toBe(words);
    expect(say(10.1)).toBe('');
    expect(pullNow(broke(['left-front-chain']), driving({ pace }))).toBe('');
  });

  test.each([
    ['medium', ['left-front-chain'], 'Left front chain off. Backwards the robot pulls left.'],
    ['hard', ['right-rear-chain'], 'Right rear chain off. Forwards the robot pulls right.'],
    ['easy', ['left-rear-chain'], 'Left rear chain off. Forwards on a slant the robot pulls left.'],
    [
      'medium',
      ['left-front-chain', 'right-front-chain'],
      '2 chains off. Backwards the robot pulls to one side.',
    ],
    [
      'medium',
      ['left-front-chain', 'right-rear-chain'],
      '2 chains off. The robot pulls to one side.',
    ],
  ] as const)('at full speed on %s, %s', (level, broken, pull) => {
    const words = `${pull} Steer against it: a repair (T) costs 50 points.`;
    const at = driving({ level, pace: 'full' });
    expect(damageNow(broke(broken), at)).toBe(words);
    expect(damageNow(broke(broken, 11), at)).toBe('');
    expect(pullNow(broke(broken, 11), at)).toBe(words);
  });

  test('a robot that is well pulls to no side', () => {
    expect(pullNow(damage({}), driving({ pace: 'full' }))).toBe('');
    expect(pullNow(undefined, driving({ pace: 'full' }))).toBe('');
  });
});

describe('after the match', () => {
  test.each([
    [0, [], 'No hard hits. Ready for the next match.'],
    [1, [], '1 hard hit. Nothing broke. Check the chains all the same.'],
    [2, ['hand'], '2 hard hits. Before the next match: change the servo of the hand.'],
    [1, ['left-rear-chain'], '1 hard hit. Before the next match: tighten the left rear chain.'],
    [
      3,
      ['left-rear-chain', 'left-rear-chain'],
      '3 hard hits. Before the next match: tighten the left rear chain.',
    ],
    [
      5,
      ['left-front-chain', 'hand', 'left-rear-chain', 'hand'],
      '5 hard hits. Before the next match: tighten 2 chains and change 2 servos.',
    ],
  ] as const)('%i hits and %s', (hardHits, worn, words) => {
    expect(hitsLine({ hardHits, worn })).toBe(words);
  });
});
