import { expect, test } from 'vitest';
import { scene, type Scene } from '../../rules/testing/scene';
import type { DriveOrder } from '../../sim/types';
import type { PieceKind } from '../../spec/pieces';
import { ConeWatch } from './cone';
import type { WayOff } from './touching';

const DT = 1 / 120;

/** In the open nursery. The test robot is 40 cm long, and 10 inches are 25 cm. */
const robotAt = (x: number, drive: Partial<DriveOrder>): Scene =>
  scene().robot('blue', 70 + x, 110, { drive });
/** With a piece under its frame that touches it, lying on its side or standing. */
const onPiece =
  (drive: Partial<DriveOrder>, { kind = 'cone' as PieceKind, tilt = 90, away = 0 } = {}) =>
  (x = 0): Scene =>
    robotAt(x, drive)
      [kind](1)
      .onMat(70 + away, 110)
      .tilt(1, tilt)
      .move(1, [0, -0.057, 0])
      .touch('robot:blue:drivetrain', 'piece:1')
      .touch('robot:blue:drivetrain', 'mat');

/** What the watch says after some seconds of the same. */
function after(watch: ConeWatch, seconds: number, look: () => Scene): WayOff | null {
  const state = look().state();
  let way: WayOff | null = null;
  for (let i = 0; i < Math.round(seconds / DT); i++)
    way = watch.update(state, state.robots[0]!, DT);
  return way;
}

test('a robot that hangs on a cone hears after two seconds that it has to go back', () => {
  const watch = new ConeWatch();
  expect(after(watch, 1.9, onPiece({ forward: 1 }))).toBeNull();
  expect(after(watch, 0.2, onPiece({ forward: 1 }))).toBe('back');
});

test('the way off is the way it came, also when it only turned', () => {
  expect(after(new ConeWatch(), 2.1, onPiece({ forward: -1 }))).toBe('forward');
  expect(after(new ConeWatch(), 2.1, onPiece({ turn: 1 }))).toBe('back');
});

test('the hint stays while the robot backs off, and leaves when it is free', () => {
  const watch = new ConeWatch();
  after(watch, 2.1, onPiece({ forward: 1 }));
  const back = onPiece({ forward: -1 });
  expect(after(watch, 1, back)).toBe('back');
  expect(after(watch, DT, () => back(-3))).toBe('back');
  expect(after(watch, DT, () => back(-7))).toBeNull();
  expect(after(watch, 1.9, () => back(-7))).toBeNull();
});

test('a cone that has gone from under the robot ends the hint at once', () => {
  const watch = new ConeWatch();
  after(watch, 2.1, onPiece({ forward: 1 }));
  expect(after(watch, DT, () => robotAt(0, { forward: 1 }))).toBeNull();
});

test('no hint without a key, on a block, before a standing cone or beside a cone', () => {
  const silent = [
    onPiece({}),
    onPiece({ forward: 1 }, { kind: 'block', tilt: 0 }),
    onPiece({ forward: 1 }, { tilt: 0 }),
    onPiece({ forward: 1 }, { away: 11 }),
  ];
  for (const look of silent) expect(after(new ConeWatch(), 4, look)).toBeNull();
});

test('a robot that drives over a cone hears nothing', () => {
  const watch = new ConeWatch();
  for (let i = 0; i < 480; i++) {
    // 5 cm each second, much slower than slow mode.
    const state = onPiece({ forward: 1 })((i * DT * 5) / 2.54 - 4).state();
    expect(watch.update(state, state.robots[0]!, DT)).toBeNull();
  }
});

test.each(['perimeter', 'bumper', 'container:blue:0:wall', 'robot:red:drivetrain'] as const)(
  'who pushes at %s stands still for another reason',
  (other) => {
    const look = () => onPiece({ forward: 1 })().touch('robot:blue:drivetrain', other);
    expect(after(new ConeWatch(), 4, look)).toBeNull();
  },
);
