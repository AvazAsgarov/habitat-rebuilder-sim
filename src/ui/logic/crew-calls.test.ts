import { afterEach, expect, test } from 'vitest';
import type { SessionStatus } from '../../modes/types';
import { closeAll, record, start } from '../../modes/testing/side-by-side';
import type { Vec3 } from '../../shared/math';
import { BUMPER, CONTAINER_SPOTS } from '../../spec/field';
import { CallWatch } from './crew-calls';
import type { Step } from '../../modes/testing/taped-match';

afterEach(closeAll);

const NURSERY: Vec3 = [-0.6, 0.1, BUMPER.centerZ + 1.4];
const BEFORE_BUMPER: Vec3 = [-0.6, 0.4, BUMPER.centerZ + 0.5];
const BEHIND_BUMPER: Vec3 = [-0.6, 0.4, BUMPER.centerZ - 0.5];
const [OWN, , , , OTHER] = CONTAINER_SPOTS.map(({ position: [x, , z] }): Vec3 => [x, 0.3, z]);

const at = (elapsed: number, toolPoint: Vec3, carrying: number, more: object = {}) =>
  ({
    phase: 'running',
    elapsed,
    robot: { team: 'blue', toolPoint, carrying, rescueIn: null, ...more },
  }) as unknown as SessionStatus;

test('one trip brings every call in its order', () => {
  const watch = new CallWatch();
  const words = [
    at(10, NURSERY, 0),
    at(12, NURSERY, 1),
    at(20, BEFORE_BUMPER, 1),
    at(23, BEHIND_BUMPER, 1),
    at(30, OWN!, 1),
    at(33, OWN!, 0),
    at(36, BEHIND_BUMPER, 0),
  ].map((status) => watch.now(status)?.word ?? null);
  expect(words).toEqual(['Stop!', 'Got it!', 'Bumper!', null, 'In place!', 'Free!', null]);
});

test('"Free!" waits until the fingers stand still', () => {
  const watch = new CallWatch();
  watch.now(at(30, OWN!, 1));
  expect(watch.now(at(31, OWN!, 0, { isHandOpening: true }))?.word).toBe('In place!');
  expect(watch.now(at(31.3, OWN!, 0))?.word).toBe('Free!');
});

test('"Got it" is news only for a moment, and then there may be room for another piece', () => {
  const watch = new CallWatch();
  watch.now(at(10, NURSERY, 0));
  expect(watch.now(at(12, NURSERY, 1))?.word).toBe('Got it!');
  expect(watch.now(at(14.9, NURSERY, 1))?.word).toBe('Got it!');
  expect(watch.now(at(15.1, NURSERY, 1))?.word).toBe('Stop!');
  watch.now(at(16, NURSERY, 3));
  expect(watch.now(at(20, NURSERY, 3)), 'the hand is full').toBeNull();
});

test('nobody has gripped what is in the hand of a match that went back in time', () => {
  const watch = new CallWatch();
  for (let elapsed = 50; elapsed < 60; elapsed++) watch.now(at(elapsed, NURSERY, 1));
  expect(watch.now(at(60, NURSERY, 2))?.word).toBe('Got it!');
  // The second piece lies on the floor again.
  for (const elapsed of [55, 56, 60, 62]) {
    expect(watch.now(at(elapsed, NURSERY, 1))?.word, `at ${elapsed}`).toBe('Stop!');
  }
  expect(watch.now(at(63, NURSERY, 2))?.word).toBe('Got it!');
});

test('five seconds back in a real match, "Got it" waits until something is gripped again', async () => {
  const { session, look } = await start({ crew: true, robotId: 'tree-lifter' });
  const { press } = record('blue', 'tree-lifter');
  const watch = new CallWatch();
  /** Plays until the hand holds more than now, and returns what was called at each picture. */
  const untilGripped = (keys: (state: ReturnType<typeof look>) => Step): string[] => {
    const words: string[] = [];
    const { carrying } = session.update().status.robot;
    for (let step = 0; step < 40 * 120; step++) {
      const { held, pressed } = keys(look());
      session.setInput({ held: new Set(held), pressed: new Set(pressed) });
      session.step();
      if (step % 4 > 0) continue;
      const { status } = session.update();
      words.push(watch.now(status)?.word ?? '');
      if (status.robot.carrying > carrying) return words;
    }
    throw new Error('it gripped nothing');
  };
  untilGripped(press);
  const second = untilGripped(press);
  expect(second.at(-1)).toBe('Got it!');
  expect(session.rewind()).toBe(true);
  const { status } = session.update();
  expect(status.robot.carrying).toBeLessThan(2);
  const still: Step = { held: [], pressed: [] };
  for (let step = 0; step < 2 * 120; step++) {
    session.setInput({ held: new Set(still.held), pressed: new Set(still.pressed) });
    session.step();
    expect(watch.now(session.update().status)?.word).not.toBe('Got it!');
  }
}, 60_000);

test('nobody has to say anything at the other team, during a rescue or before the start', () => {
  const watch = new CallWatch();
  expect(watch.now(at(10, OTHER!, 1))).toBeNull();
  expect(watch.now(at(10, OWN!, 1, { rescueIn: 2 }))).toBeNull();
  expect(watch.now({ ...at(0, NURSERY, 0), phase: 'countdown' })).toBeNull();
});
