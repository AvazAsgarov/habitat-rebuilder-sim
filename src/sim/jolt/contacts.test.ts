import { expect, test } from 'vitest';
import type { Joint } from '../../robots/types';
import type { Vec3 } from '../../shared/math';
import { ContactWatcher } from './contacts';
import { Dents } from './dents';
import { Engine, LAYER, loadJolt } from './engine';
import { sliderJoint } from './joints';
import { box } from './shapes';

const SIZE = 0.05;
const HEIGHT = 5;
const STEP = 1 / 120;
const STEPS = 60;
const GRAVITY = 9.81;

/**
 * Two halves of a robot press a row of foam blocks together with 10 N while all of it falls freely.
 * Whatever happens between them, the whole thing may only fall. Returns the speed of the first half
 * against that.
 */
async function clamp(axis: Vec3, blocks: number): Promise<number> {
  const engine = new Engine(await loadJolt());
  const at = (steps: number): Vec3 => [
    axis[0] * steps * SIZE,
    HEIGHT + axis[1] * steps * SIZE,
    axis[2] * steps * SIZE,
  ];
  const cube = () => box(engine, [SIZE, SIZE, SIZE]);
  const half = (place: number, mass: number, isClaw: boolean) =>
    engine.add({
      ref: `robot:blue:${isClaw ? 'mechanism' : 'drivetrain'}`,
      shape: cube(),
      layer: LAYER.blue,
      surface: 'plastic',
      position: at(place),
      mass,
      pressedMass: 0.2,
    });
  const frame = half(0, 5, false);
  const pieces = Array.from({ length: blocks }, (_, i) =>
    engine.add({
      ref: `piece:${i}`,
      shape: cube(),
      layer: LAYER.piece,
      surface: 'foam',
      position: at(i + 1),
      mass: 0.002,
    }),
  );
  const claw = half(blocks + 1, 1, true);
  const joint: Joint = {
    id: 'clamp',
    type: 'slider',
    parent: 'frame',
    child: 'claw',
    anchor: at(0),
    axis,
    min: -SIZE,
    max: SIZE,
    drive: { type: 'servo', strength: 10 },
    speed: 0.1,
  };
  const motor = sliderJoint(engine, frame, claw, joint);
  const contacts = new ContactWatcher(
    engine,
    new Dents(new Map(pieces.map((piece) => [piece, 'block']))),
  );
  for (let i = 0; i < STEPS; i += 1) {
    // In a match a piece comes near before it is clamped. Here the first step stands for that.
    motor.drive({ speed: -0.1, limit: i > 0 ? 10 : 0 });
    contacts.begin(STEP);
    engine.step(STEP);
  }
  const [x, y, z] = frame.velocity;
  contacts.dispose();
  engine.dispose();
  return Math.hypot(x, y + GRAVITY * STEP * STEPS, z);
}

test.each([
  ['beside each other', [1, 0, 0], 1],
  ['beside each other, two blocks', [1, 0, 0], 2],
  ['the claw above', [0, 1, 0], 1],
  ['the claw below', [0, -1, 0], 1],
] as const)('a robot cannot push itself away on foam it clamps: %s', async (_, axis, blocks) => {
  expect(await clamp(axis, blocks)).toBeLessThan(0.05);
});
