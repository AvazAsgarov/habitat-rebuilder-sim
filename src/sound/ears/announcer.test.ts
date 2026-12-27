import { expect, test } from 'vitest';
import type { Moment, SessionPhase, SessionStatus } from '../../modes/types';
import type { Team } from '../../spec/field';
import type { RuleId } from '../../spec/rules';
import { Announcer, Queue, type Call } from './announcer';

const status = (
  phase: SessionPhase,
  { countdown = 0, remaining = null as number | null, rewinds = 0 } = {},
) => ({ phase, countdown, remaining, rewinds }) as SessionStatus;

const moment = (kind: Moment['kind'], team: Team, rule: RuleId | null = null) =>
  ({ kind, team, rule, points: 0 }) as Moment;

const names = (calls: readonly Call[]) => calls.map(({ signal }) => signal);

/** The clock of a whole match, 60 pictures a second. */
function* clock(seconds: number): Generator<SessionStatus> {
  for (let i = 180; i > 0; i--)
    yield status('countdown', { countdown: i / 60, remaining: seconds });
  for (let i = seconds * 60; i > 0; i--) yield status('running', { remaining: i / 60 });
  for (let i = 0; i < 90; i++) yield status('settling', { remaining: 0 });
  for (let i = 0; i < 90; i++) yield status('finished', { remaining: 0 });
}

test('a match counts down, starts, counts its last ten seconds and ends', () => {
  const announcer = new Announcer(['blue']);
  const heard = [...clock(30)].flatMap((now, i) =>
    announcer.follow(now).map(({ signal }) => `${signal} ${Math.round(i / 60)}`),
  );
  expect(heard).toEqual([
    ...['count 0', 'count 1', 'count 2', 'start 3'],
    ...['tick 23', 'tick 24', 'tick 25', 'tick 26', 'tick 27', 'tick 28', 'tick 29'],
    ...['count 30', 'count 31', 'count 32', 'end 33'],
  ]);
});

test('free practice has no clock, and so no ticking', () => {
  const announcer = new Announcer(['blue']);
  announcer.follow(status('countdown', { countdown: 0.01 }));
  expect(names(announcer.follow(status('running')))).toEqual(['start']);
  for (let i = 0; i < 600; i++) expect(announcer.follow(status('running'))).toEqual([]);
});

test('whoever goes back hears a soft tick and no new start', () => {
  const announcer = new Announcer(['blue']);
  announcer.follow(status('running', { remaining: 7.5 }));
  const back = { remaining: 12.5, rewinds: 1 };
  expect(names(announcer.follow(status('countdown', { ...back, countdown: 1 })))).toEqual(['tick']);
  expect(announcer.follow(status('countdown', { ...back, countdown: 0.5 }))).toEqual([]);
  expect(announcer.follow(status('running', back))).toEqual([]);
  // Twice in a row, before the match went on.
  announcer.follow(status('countdown', { ...back, countdown: 0.9 }));
  const again = { remaining: 17, rewinds: 2, countdown: 1 };
  expect(names(announcer.follow(status('countdown', again)))).toEqual(['tick']);
  // The last ten seconds come once more.
  announcer.follow(status('running', { remaining: 10.01, rewinds: 2 }));
  expect(names(announcer.follow(status('running', { remaining: 9.99, rewinds: 2 })))).toEqual([
    'tick',
  ]);
});

test('whoever switches the sound on in the middle hears no start that is long over', () => {
  const announcer = new Announcer(['blue']);
  announcer.follow(status('countdown', { countdown: 2 }));
  announcer.forget();
  expect(announcer.follow(status('running', { remaining: 100 }))).toEqual([]);
  announcer.forget();
  expect(announcer.follow(status('running', { remaining: 5.5 }))).toEqual([]);
  expect(names(announcer.follow(status('running', { remaining: 4.9 })))).toEqual(['tick']);
});

test('a match that is ended before its start has no end signal', () => {
  const announcer = new Announcer(['blue']);
  announcer.follow(status('countdown', { countdown: 2 }));
  expect(announcer.follow(status('finished'))).toEqual([]);
});

test('every piece has its note, and a tree has more', () => {
  const announcer = new Announcer(['blue']);
  const rules: RuleId[] = ['S-BLOCK1', 'S-BLOCK2', 'S-CONE', 'S-TREE'];
  expect(names(announcer.tell(rules.map((rule) => moment('gain', 'blue', rule))))).toEqual([
    ...['block-1', 'block-2', 'cone', 'tree'],
  ]);
});

test('of the opponent one hears trees and penalties, and softer', () => {
  const announcer = new Announcer(['blue']);
  const calls = announcer.tell([
    moment('gain', 'red', 'S-BLOCK1'),
    moment('gain', 'red', 'S-TREE'),
    moment('loss', 'red', 'S-TREE'),
    moment('penalty', 'red', 'P-TOUCH'),
  ]);
  expect(calls).toEqual([
    { signal: 'tree', whose: 'red', isFar: true },
    { signal: 'whistle', whose: 'red', isFar: true },
  ]);
  expect(names(announcer.tell([moment('lead', 'red')]))).toEqual(['behind']);
  expect(names(announcer.tell([moment('lead', 'blue')]))).toEqual(['ahead']);
});

test('two friends both hear everything of both', () => {
  const announcer = new Announcer(['blue', 'red']);
  const both = (['blue', 'red'] as const).flatMap((team) =>
    announcer.tell([moment('gain', team, 'S-BLOCK1'), moment('lead', team), moment('loss', team)]),
  );
  expect(names(both)).toEqual(['block-1', 'ahead', 'loss', 'block-1', 'ahead', 'loss']);
  expect(both.some(({ isFar }) => isFar)).toBe(false);
});

const call = (signal: Call['signal']): Call => ({ signal, whose: 'blue', isFar: false });

test('signals at the same time follow each other, the most important one first', () => {
  const plan = new Queue().plan([call('block-1'), call('tree'), call('whistle')], 10);
  expect(names(plan)).toEqual(['whistle', 'tree', 'block-1']);
  expect(plan[0]!.at).toBe(10);
  for (let i = 1; i < plan.length; i++) {
    expect(plan[i]!.at - plan[i - 1]!.at).toBeGreaterThan(0.3);
  }
});

test('one whistle is enough for everything that went wrong at once', () => {
  const queue = new Queue();
  expect(names(queue.plan([call('whistle'), call('whistle')], 1))).toEqual(['whistle']);
  expect(queue.plan([call('whistle')], 1.5)).toEqual([]);
  expect(names(queue.plan([call('whistle')], 4))).toEqual(['whistle']);
});

test('a flood of signals never comes late: what would is left out', () => {
  const queue = new Queue();
  const flood = Array.from({ length: 40 }, () => call('block-1'));
  const plan = queue.plan(flood, 5);
  expect(plan.length).toBeLessThan(6);
  for (const { at } of plan) expect(at - 5).toBeLessThan(1.2);
  // The clock is on time all the same.
  expect(queue.plan([call('end')], 5)[0]!.at).toBe(5);
  queue.clear();
  expect(queue.plan([call('block-1')], 5)[0]!.at).toBe(5);
});
