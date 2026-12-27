import { expect, test } from 'vitest';
import type { PenaltyId } from '../../spec/rules';
import { missedMost, percentOf, rulingWords, seenLine, wrongLine } from './judge-words';

test('100 % means that nothing was missed and nothing was wrong', () => {
  expect(percentOf({ right: 12, wrong: 0, missed: 0 })).toBe(100);
  expect(percentOf({ right: 299, wrong: 1, missed: 0 })).toBe(99);
  expect(percentOf({ right: 0, wrong: 0, missed: 0 })).toBe(100);
});

test('the lines below the mark', () => {
  const mark = { right: 9, wrong: 1, missed: 3 };
  expect(`${seenLine(mark)}, ${wrongLine(mark)}`).toBe('9 of 12 seen, 1 wrong call');
  expect(wrongLine({ ...mark, wrong: 0 })).toBe('no wrong calls');
  expect(wrongLine({ ...mark, wrong: 2 })).toBe('2 wrong calls');
});

test('the rule that was missed most is the one to look out for', () => {
  const missed = (...rules: PenaltyId[]) =>
    missedMost({ missed: rules.map((rule) => ({ rule, team: 'red', time: 1, until: 1 })) });
  expect(missed()).toBeNull();
  expect(missed('P-HIT', 'P-CROSS', 'P-CROSS', 'P-WALL')).toBe('P-CROSS');
  expect(missed('P-HIT', 'P-CROSS')).toBe('P-HIT');
});

test('what the rules leave open is said as it is, with what we count', () => {
  const ruling = (more: object) =>
    rulingWords({
      kind: 'open',
      call: null,
      violation: { rule: 'P-HIT', team: 'red', time: 1, until: 1, isOpen: true, ...more },
    });
  expect(ruling({}).title).toBe('Hard to say');
  const { title, text } = ruling({ byPush: true, isOurs: true });
  expect(title).toBe('Rule not clear');
  expect(text).toMatch(/^Red.*pushed it away\. We count it/);
});

test('a hit by both robots says that both teams pay, and any other hit does not', () => {
  const violation = { rule: 'P-HIT', team: 'blue', time: 1, until: 1 } as const;
  const said = (kind: 'right' | 'missed', doBothPay: boolean) =>
    rulingWords({ kind, call: null, violation, doBothPay }).text;
  const alone = 'Blue ran into Red\u2019s robot or pushed it away.';
  expect(said('right', false)).toBe(alone);
  expect(said('right', true)).toBe(`${alone} They ran into each other, so both pay.`);
  expect(said('missed', true)).toBe(said('right', true));
});

test('a crossing beside the nursery is told as one', () => {
  const violation = { rule: 'P-CROSS', team: 'blue', time: 1, until: 1, inLane: true } as const;
  expect(rulingWords({ kind: 'missed', call: null, violation }).text).toContain(
    'out of the nursery',
  );
});

test('a rescue in the own Starting Plot is a wrong call with a reason', () => {
  const call = { rule: 'P-TOUCH', team: 'blue', time: 20 } as const;
  const { title, text } = rulingWords({ kind: 'free', call, violation: null });
  expect(`${title}. ${text}`).toBe(
    'No, that was free. Blue may touch its robot inside its own Starting Plot.',
  );
});

test('after a wrong call nobody hears what the right one is', () => {
  const call = { rule: 'P-HIT', team: 'blue', time: 20 } as const;
  const said = (kind: 'wrong-team' | 'wrong-rule' | 'nothing') =>
    Object.values(rulingWords({ kind, call, violation: null })).join(' ');
  expect(said('wrong-team')).toBe('Not Blue Look at the other robot.');
  expect(said('wrong-rule')).toBe('Not this rule Blue did break another one.');
  expect(said('nothing')).toBe('No Blue did not do that just now.');
});
