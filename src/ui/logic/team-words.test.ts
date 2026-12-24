import { expect, test } from 'vitest';
import { hitWarning, lossTitle } from './team-words';

test('a tree that falls has words, and a loose piece has its counter instead', () => {
  expect(lossTitle('S-TREE')).toBe('Your tree fell');
  expect(lossTitle('P-LOOSE')).toBeNull();
});

test('the warning about disqualification starts with the second hit, for either robot', () => {
  for (const side of ['you', 'bot'] as const) {
    expect(hitWarning('P-HIT', 1, side)).toBeNull();
    expect(hitWarning('P-HIT', 2, side)).toContain('disqualify');
    expect(hitWarning('P-HIT', 5, side)).toContain('disqualify');
    expect(hitWarning('P-CROSS', 4, side)).toBeNull();
  }
});
