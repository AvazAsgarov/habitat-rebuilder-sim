import { expect, test } from 'vitest';
import { scene, type Scene } from '../../rules/testing/scene';
import { HoldWatch } from './hold';
import type { WayOff } from './touching';

const DT = 1 / 120;

/** In the open nursery, `x` inches from where it began, with a block at its frame. */
const held = (x = 0, heading = 90): Scene =>
  scene()
    .robot('blue', 70 + x, 110, { heading })
    .block(1)
    .onMat(70, 100)
    .touch('robot:blue:drivetrain', 'piece:1')
    .touch('robot:blue:drivetrain', 'mat');

/** What the watch says after some seconds of the same. */
function after(watch: HoldWatch, seconds: number, key: WayOff | null, look = held()) {
  const state = look.state();
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    watch.update(state, state.robots[0]!, key, DT);
  }
  return watch.way;
}

test('a robot that pieces hold hears after three seconds with the key down that it has to go back', () => {
  const watch = new HoldWatch();
  expect(after(watch, 2.9, 'forward')).toBeNull();
  expect(after(watch, 0.2, 'forward')).toBe('back');
  expect(after(new HoldWatch(), 3.1, 'back')).toBe('forward');
});

test('it hears nothing when the key was let go or changed in between', () => {
  const watch = new HoldWatch();
  for (const key of ['forward', null, 'forward', 'back'] as const) {
    expect(after(watch, 2.9, key)).toBeNull();
  }
});

test('it hears nothing while it turns on the spot or creeps along', () => {
  const turning = new HoldWatch();
  const creeping = new HoldWatch();
  for (let i = 0; i < 60; i++) {
    expect(after(turning, 0.1, 'forward', held(0, 90 + 1.5 * i))).toBeNull();
    expect(after(creeping, 0.1, 'forward', held(0.2 * i))).toBeNull();
  }
  expect(after(new HoldWatch(), 4, null)).toBeNull();
});

test('it keeps the hint until it is free', () => {
  const watch = new HoldWatch();
  after(watch, 3.1, 'forward');
  expect(after(watch, 1, 'back', held(-5))).toBe('back');
  expect(after(watch, DT, 'back', held(-7))).toBeNull();
  after(watch, 3.1, 'forward');
  expect(after(watch, DT, null, held(0, 60))).toBeNull();
});

test('it hears of the other way when the first one does not help', () => {
  const watch = new HoldWatch();
  after(watch, 3.1, 'forward');
  expect(after(watch, 2.9, 'back')).toBe('back');
  expect(after(watch, 0.2, 'back')).toBe('forward');
});

test.each(['perimeter', 'bumper', 'container:blue:0:wall', 'robot:red:drivetrain'] as const)(
  'who pushes at %s stands still for another reason',
  (other) => {
    const look = held().touch('robot:blue:drivetrain', other);
    expect(after(new HoldWatch(), 4, 'forward', look)).toBeNull();
  },
);

test('who builds at a container hears nothing, whatever lies between', () => {
  const look = held().touch('container:blue:0:wall', 'piece:1');
  expect(after(new HoldWatch(), 4, 'forward', look)).toBeNull();
});

test('a piece in the hand holds no robot, and nor does the hand of the team', () => {
  const inHand = scene().robot('blue', 70, 110).block(1).onMat(70, 100).grip('blue', 1);
  expect(after(new HoldWatch(), 4, 'forward', inHand)).toBeNull();
  const lifted = held().robot('blue', 70, 110, { rescueIn: 2 });
  expect(after(new HoldWatch(), 4, 'forward', lifted)).toBeNull();
});

test('goes on from a saved moment as if nothing had happened', () => {
  const watch = new HoldWatch();
  after(watch, 2, 'forward');
  const saved = watch.save();
  after(watch, 2, 'forward');
  watch.restore(saved);
  expect(watch.way).toBeNull();
  expect(after(watch, 0.9, 'forward')).toBeNull();
  expect(after(watch, 0.2, 'forward')).toBe('back');
});
