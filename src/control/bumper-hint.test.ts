import { describe, expect, test } from 'vitest';
import { scene, type Scene } from '../rules/testing/scene';
import type { RobotState } from '../sim/types';
import { BUMPER } from '../spec/field';
import { BumperWatch, HandWatch, HoldWatch } from './bumper-hint';
import type { WayOff } from './cone-hint';

const DT = 1 / 120;

/** A robot whose footprint reaches 20 cm to both sides of its middle. */
const robotAt = (across: number): RobotState => {
  const z = BUMPER.centerZ + across;
  return {
    ...scene().robot('blue', 60, 100).state().robots[0]!,
    position: [-1, 0, z],
    footprint: [
      [-1.2, z - 0.2],
      [-0.8, z - 0.2],
      [-0.8, z + 0.2],
      [-1.2, z + 0.2],
    ],
    // The program may hold the robot back, so its order does not count.
    drive: { forward: 0, turn: 0 },
  };
};

/** Seconds at which the hint appears while the robot is at `place(second)`. */
function hints(watch: BumperWatch, seconds: number, place: (time: number) => number, wants = true) {
  const times: number[] = [];
  let isShown = false;
  for (let i = 0; i < seconds / DT; i++) {
    const wasShown = isShown;
    isShown = watch.update(robotAt(place(i * DT)), wants, DT);
    if (isShown && !wasShown) times.push(i * DT);
  }
  return times;
}

test('a robot that drives on the bumper for two seconds without getting on gets the hint once', () => {
  const times = hints(new BumperWatch(), 10, () => 0.1);
  expect(times).toHaveLength(1);
  expect(times[0]).toBeCloseTo(2, 1);
});

test('the hint stays until the robot is off the bumper', () => {
  const watch = new BumperWatch();
  hints(watch, 3, () => 0.1);
  expect(watch.update(robotAt(0), true, DT)).toBe(true);
  expect(watch.update(robotAt(-0.3), false, DT)).toBe(true);
  expect(watch.update(robotAt(-0.4), false, DT)).toBe(false);
});

test('the next crossing can bring the hint again', () => {
  const watch = new BumperWatch();
  expect(hints(watch, 3, () => 0.1)).toHaveLength(1);
  expect(hints(watch, 3, () => 0.6)).toHaveLength(0);
  expect(hints(watch, 3, () => 0.1)).toHaveLength(1);
});

test('no hint for a slow crossing, a stop without a key, or driving beside the bumper', () => {
  const slowly = (time: number): number => 0.5 - 0.1 * time;
  expect(hints(new BumperWatch(), 10, slowly)).toEqual([]);
  expect(hints(new BumperWatch(), 10, () => 0.1, false)).toEqual([]);
  expect(hints(new BumperWatch(), 10, () => 0.4)).toEqual([]);
});

test('just under two seconds is not enough', () => {
  const freed = (time: number): number => (time < 1.8 ? 0.1 : 0.1 - (time - 1.8) * 0.5);
  expect(hints(new BumperWatch(), 4, freed)).toEqual([]);
});

describe('a robot whose hand meets the bumper first', () => {
  /** South of the bumper and looking at it, with the hand on its foot or free. */
  const atFoot = (touches = true, back = 0): Scene => {
    const look = scene().robot('blue', 40, 72 - back, { heading: 90 });
    return touches ? look.touch('robot:blue:mechanism', 'bumper') : look;
  };

  function after(watch: HandWatch, seconds: number, look = atFoot(), drives = true): boolean {
    const state = look.state();
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      watch.update(state, state.robots[0]!, drives, DT);
    }
    return watch.needsHelp;
  }

  test('gets the hint after two seconds with the key down', () => {
    const watch = new HandWatch();
    expect(after(watch, 1.9)).toBe(false);
    expect(after(watch, 0.2)).toBe(true);
    expect(after(new HandWatch(), 4, atFoot(), false)).toBe(false);
  });

  test('gets it too when the hand bounces', () => {
    const watch = new HandWatch();
    for (let i = 0; i < 5; i++) {
      after(watch, 0.1);
      after(watch, 0.4, atFoot(false, 2));
    }
    expect(watch.needsHelp).toBe(true);
  });

  test('hears nothing with the hand up, or while it gets on', () => {
    expect(after(new HandWatch(), 5, atFoot(false))).toBe(false);
    const watch = new HandWatch();
    // Two inches in each half second: slower than any crossing.
    for (let i = 0; i < 12; i++) expect(after(watch, 0.5, atFoot(true, -2 * i))).toBe(false);
  });

  test('loses the hint once the hand is up, the robot has gone, or the team lifts it', () => {
    const lifted = () => atFoot().robot('blue', 40, 72, { heading: 90, rescueIn: 4 });
    for (const [look, seconds] of [
      [atFoot(false), 1.1],
      [atFoot(true, 7), DT],
      [lifted(), 1.1],
    ] as const) {
      const watch = new HandWatch();
      expect(after(watch, 2.1)).toBe(true);
      expect(after(watch, seconds, look)).toBe(false);
    }
  });

  test('goes on from a saved moment as if nothing had happened', () => {
    const watch = new HandWatch();
    after(watch, 1.5);
    const saved = watch.save();
    after(watch, 1);
    watch.restore(saved);
    expect(after(watch, 0.4)).toBe(false);
    expect(after(watch, 0.2)).toBe(true);
  });
});

describe('a robot that pieces hold', () => {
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

  test('hears after three seconds with the key down that it has to go back', () => {
    const watch = new HoldWatch();
    expect(after(watch, 2.9, 'forward')).toBeNull();
    expect(after(watch, 0.2, 'forward')).toBe('back');
    expect(after(new HoldWatch(), 3.1, 'back')).toBe('forward');
  });

  test('hears nothing when the key was let go or changed in between', () => {
    const watch = new HoldWatch();
    for (const key of ['forward', null, 'forward', 'back'] as const) {
      expect(after(watch, 2.9, key)).toBeNull();
    }
  });

  test('hears nothing while it turns on the spot or creeps along', () => {
    const turning = new HoldWatch();
    const creeping = new HoldWatch();
    for (let i = 0; i < 60; i++) {
      expect(after(turning, 0.1, 'forward', held(0, 90 + 1.5 * i))).toBeNull();
      expect(after(creeping, 0.1, 'forward', held(0.2 * i))).toBeNull();
    }
    expect(after(new HoldWatch(), 4, null)).toBeNull();
  });

  test('keeps the hint until it is free', () => {
    const watch = new HoldWatch();
    after(watch, 3.1, 'forward');
    expect(after(watch, 1, 'back', held(-5))).toBe('back');
    expect(after(watch, DT, 'back', held(-7))).toBeNull();
    after(watch, 3.1, 'forward');
    expect(after(watch, DT, null, held(0, 60))).toBeNull();
  });

  test('hears of the other way when the first one does not help', () => {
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
});
