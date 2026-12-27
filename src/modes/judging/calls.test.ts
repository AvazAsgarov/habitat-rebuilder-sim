import { describe, expect, test } from 'vitest';
import type { Team } from '../../spec/field';
import type { PenaltyId } from '../../spec/rules';
import { doBothPay, EARLY, judgeCalls, markOf, REACTION, type Call, type Violation } from './calls';

const seen = (
  rule: PenaltyId,
  team: Team,
  time: number,
  change: Partial<Violation> = {},
): Violation => ({ rule, team, time, until: time, ...change });
const call = (rule: PenaltyId, team: Team, time: number): Call => ({ rule, team, time });

const hit = seen('P-HIT', 'blue', 20);
const kindsOf = (calls: readonly Call[], log: readonly Violation[], now?: number): string[] =>
  judgeCalls(calls, log, now).verdicts.map(({ kind }) => kind);

test('the right team and rule are right, from just before it until some seconds after it', () => {
  const at = (time: number): string[] => kindsOf([call('P-HIT', 'blue', time)], [hit]);
  expect(at(20)).toEqual(['right']);
  expect(at(20 - EARLY)).toEqual(['right']);
  expect(at(20 + REACTION)).toEqual(['right']);
  expect(at(20 - EARLY - 0.01)).toEqual(['nothing']);
  expect(at(20 + REACTION + 0.01)).toEqual(['late']);
});

test('what can still be seen can still be called', () => {
  const load = seen('P-CARRY', 'red', 30, { until: 36 });
  expect(kindsOf([call('P-CARRY', 'red', 38)], [load])).toEqual(['right']);
});

test('the wrong team, the wrong rule, a second time and out of nothing are what they are', () => {
  expect(kindsOf([call('P-HIT', 'red', 21)], [hit])).toEqual(['wrong-team']);
  expect(kindsOf([call('P-CROSS', 'blue', 21)], [hit])).toEqual(['wrong-rule']);
  expect(kindsOf([call('P-HIT', 'blue', 21), call('P-HIT', 'blue', 22)], [hit])).toEqual([
    'right',
    'twice',
  ]);
  expect(kindsOf([call('P-HIT', 'blue', 90)], [hit])).toEqual(['nothing']);
});

test('two at the same time can both be called', () => {
  const both = [hit, seen('P-CARRY', 'red', 20, { until: 25 })];
  const calls = [call('P-CARRY', 'red', 21), call('P-HIT', 'blue', 21)];
  const judgement = judgeCalls(calls, both);
  expect(judgement.verdicts.map(({ kind }) => kind)).toEqual(['right', 'right']);
  expect(judgement.missed).toEqual([]);
});

describe('two robots that drive into each other', () => {
  const both = [hit, seen('P-HIT', 'red', 20)];

  test('are one hit to see: whoever calls one of them has missed nothing', () => {
    const judgement = judgeCalls([call('P-HIT', 'red', 21)], both);
    expect(markOf(judgement)).toEqual({ right: 1, wrong: 0, missed: 0 });
    expect(judgement.spared).toEqual([hit]);
  });

  test('count twice for whoever calls both, and also for whoever calls none', () => {
    const calls = [call('P-HIT', 'red', 21), call('P-HIT', 'blue', 21.5)];
    expect(markOf(judgeCalls(calls, both))).toEqual({ right: 2, wrong: 0, missed: 0 });
    expect(markOf(judgeCalls([], both))).toEqual({ right: 0, wrong: 0, missed: 2 });
  });

  test('both pay only when the referee is sure about both', () => {
    expect(both.map((one) => doBothPay(one, both))).toEqual([true, true]);
    expect(doBothPay(hit, [hit])).toBe(false);
    const doubt = seen('P-HIT', 'red', 20, { isOpen: true });
    expect([hit, doubt].map((one) => doBothPay(one, [hit, doubt]))).toEqual([false, false]);
    expect(doBothPay(hit, [hit, seen('P-CROSS', 'red', 20)])).toBe(false);
  });

  test('are two hits when one comes after the other', () => {
    const later = [hit, seen('P-HIT', 'red', 20.2)];
    expect(markOf(judgeCalls([call('P-HIT', 'red', 21)], later)).missed).toBe(1);
    expect(doBothPay(hit, later)).toBe(false);
  });
});

test('of two hits in a row each needs its own call, and the older one goes first', () => {
  const second = seen('P-HIT', 'blue', 22);
  const { verdicts } = judgeCalls(
    [call('P-HIT', 'blue', 22.5), call('P-HIT', 'blue', 22.6)],
    [hit, second],
  );
  expect(verdicts).toEqual([
    { kind: 'right', violation: hit },
    { kind: 'right', violation: second },
  ]);
});

test('it is missed only when nobody can call it any more', () => {
  expect(judgeCalls([], [hit], 20 + REACTION).missed).toEqual([]);
  expect(judgeCalls([], [hit], 20 + REACTION + 0.01).missed).toEqual([hit]);
});

describe('what nobody can be sure of', () => {
  const push = seen('P-HIT', 'red', 40, { isOpen: true });

  test('is neither right nor wrong nor missed', () => {
    const judgement = judgeCalls([call('P-HIT', 'red', 41)], [push]);
    expect(judgement.verdicts).toEqual([{ kind: 'open', violation: push }]);
    expect(markOf(judgement)).toEqual({ right: 0, wrong: 0, missed: 0 });
    expect(judgeCalls([], [push]).missed).toEqual([]);
  });

  test('does not take the place of something certain', () => {
    const sure = seen('P-HIT', 'red', 40.5);
    expect(kindsOf([call('P-HIT', 'red', 41)], [push, sure])).toEqual(['right']);
  });
});

test('a late call is missed, but not wrong on top of that', () => {
  const judgement = judgeCalls([call('P-HIT', 'blue', 28)], [hit]);
  expect(markOf(judgement)).toEqual({ right: 0, wrong: 0, missed: 1 });
});
