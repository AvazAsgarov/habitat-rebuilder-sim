import { expect, test } from 'vitest';
import { getRobot } from '../../robots';
import type { Joint } from '../../robots/types';
import { fromAxisAngle, type Vec3 } from '../../shared/math';
import { GRAVITY } from '../../spec/units';
import { ContactWatcher } from './contacts';
import { Dents } from './dents';
import { Engine, LAYER, loadJolt } from './engine';
import { addField } from './field';
import { sliderJoint } from './joints';
import { box, compoundOf, partShape } from './shapes';

const SIZE = 0.05;
const HEIGHT = 5;
const STEP = 1 / 120;
const STEPS = 60;
/** Turned by 45 degrees. */
const EDGE_ON = fromAxisAngle([0, 0, 1], Math.PI / 4);

/**
 * Two halves of a robot press a row of foam blocks together with 10 N while all of it falls freely.
 * Whatever happens between them, the whole thing may only fall. Returns the speed of the first half
 * against that.
 */
async function clamp(axis: Vec3, blocks: number, isWedged = false): Promise<number> {
  const engine = new Engine(await loadJolt());
  const at = (steps: number): Vec3 => [
    axis[0] * steps * SIZE,
    HEIGHT + axis[1] * steps * SIZE,
    axis[2] * steps * SIZE,
  ];
  const cube = () => box(engine, [SIZE, SIZE, SIZE]);
  // Two bars of a frame from which the edge of a block looks out, and its flat side behind them.
  const bars = () =>
    compoundOf(
      engine,
      [1, -1].map((side) => ({
        shape: cube(),
        at: [SIZE * (1 - Math.SQRT1_2), side * SIZE * Math.SQRT1_2, 0],
        rotation: EDGE_ON,
      })),
    );
  const half = (place: number, mass: number, isClaw: boolean) =>
    engine.add({
      ref: `robot:blue:${isClaw && !isWedged ? 'mechanism' : 'drivetrain'}`,
      shape: isWedged && !isClaw ? bars() : cube(),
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
      ...(isWedged && { rotation: EDGE_ON }),
      mass: 0.002,
    }),
  );
  const claw = half(blocks + (isWedged ? 0.5 + Math.SQRT1_2 : 1), 1, true);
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

test('nor on foam that is stuck between the bars of its frame', async () => {
  expect(await clamp([1, 0, 0], 1, true)).toBeLessThan(0.05);
});

/**
 * Once a robot fell on its back, and in exactly this place the engine took the wrong side of the mat.
 * It pushed the claw through it within one step, and the robot flew out of the field.
 */
test('the mat never pushes anything down', async () => {
  const engine = new Engine(await loadJolt());
  addField(engine);
  const part = getRobot('class-bot-plus').parts.find(({ id }) => id === 'claw')!;
  const claw = engine.add({
    ref: 'robot:blue:mechanism',
    shape: partShape(engine, part),
    layer: LAYER.blue,
    surface: 'plastic',
    position: [-0.9629351496696472, 0.023036563768982887, 1.0918188095092773],
    rotation: [-0.68254154920578, -0.17346996068954468, 0.6979432106018066, 0.13007894158363342],
    mass: part.mass,
  });
  const contacts = new ContactWatcher(engine, new Dents(new Map()));
  const start = claw.position[1];
  contacts.begin(STEP);
  engine.step(STEP);
  expect(claw.position[1]).toBeGreaterThan(start - 0.002);
  contacts.dispose();
  engine.dispose();
});
