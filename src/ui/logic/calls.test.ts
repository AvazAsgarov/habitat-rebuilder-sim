import { expect, test } from 'vitest';
import type { SessionStatus } from '../../modes/types';
import type { Vec3 } from '../../shared/math';
import { BUMPER, CONTAINER_SPOTS } from '../../spec/field';
import { CallWatch } from './calls';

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

test('"Got it" is news only for a moment, and then there may be room for another piece', () => {
  const watch = new CallWatch();
  watch.now(at(10, NURSERY, 0));
  expect(watch.now(at(12, NURSERY, 1))?.word).toBe('Got it!');
  expect(watch.now(at(14.9, NURSERY, 1))?.word).toBe('Got it!');
  expect(watch.now(at(15.1, NURSERY, 1))?.word).toBe('Stop!');
  watch.now(at(16, NURSERY, 3));
  expect(watch.now(at(20, NURSERY, 3)), 'the hand is full').toBeNull();
});

test('nobody has to say anything at the other team, during a rescue or before the start', () => {
  const watch = new CallWatch();
  expect(watch.now(at(10, OTHER!, 1))).toBeNull();
  expect(watch.now(at(10, OWN!, 1, { rescueIn: 2 }))).toBeNull();
  expect(watch.now({ ...at(0, NURSERY, 0), phase: 'countdown' })).toBeNull();
});
