import { expect, test } from 'vitest';
import { RULES, type RuleId } from '../../spec/rules';
import { hitWarning, reasonOf } from './team-words';

const PENALTIES = (Object.keys(RULES) as RuleId[]).filter((id) => RULES[id].points < 0);

test.each(PENALTIES)('%s has own words for the bot', (rule) => {
  expect(reasonOf(rule, 'you')).toBe(RULES[rule].reason);
  const words = reasonOf(rule, 'bot');
  expect(words).not.toBe(RULES[rule].reason);
  // The bot is not "you": only its victim may be.
  expect(words.replace(/your (field|robot)/, '')).not.toMatch(/\byour?\b/i);
});

test('the warning about disqualification starts with the second hit, for either robot', () => {
  for (const side of ['you', 'bot'] as const) {
    expect(hitWarning('P-HIT', 1, side)).toBeNull();
    expect(hitWarning('P-HIT', 2, side)).toContain('disqualify');
    expect(hitWarning('P-HIT', 5, side)).toContain('disqualify');
    expect(hitWarning('P-CROSS', 4, side)).toBeNull();
  }
});
