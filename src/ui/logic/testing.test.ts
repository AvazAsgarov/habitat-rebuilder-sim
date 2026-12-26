import { expect, test } from 'vitest';
import type { SessionStatus } from '../../modes/types';
import { makeBill } from './bill';
import { warningNow } from './hints';
import { ALONE } from './key-names';
import { matchResult, robotStatus, side, trees } from './testing';

test('a made-up result adds up, with nothing in it and with everything', () => {
  const full = trees(3, { 'P-LOOSE': 2, 'P-HIT': 1 });
  for (const { score, log } of [matchResult(), matchResult(side('blue', full))]) {
    expect(makeBill(score, log).total).toBe(score.total);
  }
  expect(matchResult().score.total).toBe(0);
});

test('what a test says about a result counts', () => {
  const red = matchResult({ team: 'red', seconds: 30, ...side('red', trees(1)) });
  expect(red).toMatchObject({ team: 'red', seconds: 30, modeId: 'solo-match', rewinds: 0 });
  expect(red.score).toMatchObject({ team: 'red', trees: 1 });
});

test('a made-up robot has no trouble, until a test gives it some', () => {
  const driving = { level: 'easy', pace: 'calm', remaining: 100, isRescueFree: false } as const;
  const warning = (robot = robotStatus()): string =>
    warningNow({ phase: 'running', robot } as SessionStatus, driving, ALONE).text;
  expect(warning()).toBe('');
  expect(warning(robotStatus({ isStuckOnBumper: true }))).not.toBe('');
});
