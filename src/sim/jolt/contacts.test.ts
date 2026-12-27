import { expect, test } from 'vitest';
import { getRobot } from '../../robots';
import { posePositions } from '../../robots/placing';
import type { Joint } from '../../robots/types';
import { fromAxisAngle, IDENTITY, length, sub, type Transform, type Vec3 } from '../../shared/math';
import { GRAVITY } from '../../spec/units';
import { ContactWatcher } from './contacts';
import { Dents } from './dents';
import { Engine, LAYER, loadJolt } from './engine';
import { addField } from './field';
import { sliderJoint } from './joints';
import { RobotBodies } from './robot';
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

type Places = readonly [Transform, Transform];

/**
 * Roller Tube and Tree Lifter start at rest in these places. Returns the longest way that a frame
 * moved in one step, and how much farther from each other the two are in the end. Without the watcher
 * the engine does what it wants.
 */
async function meet(places: Places, steps: number, isWatched = true) {
  const engine = new Engine(await loadJolt());
  const robots = [
    new RobotBodies(engine, getRobot('roller-tube'), 'blue'),
    new RobotBodies(engine, getRobot('tree-lifter'), 'red'),
  ];
  robots.forEach((robot, i) => robot.place(places[i]!, posePositions(robot.definition, 'start')));
  const contacts = isWatched ? new ContactWatcher(engine, new Dents(new Map())) : null;
  const now = (): Vec3[] => robots.map(({ frame }) => frame.position);
  const gap = ([a, b]: readonly Vec3[]): number => length(sub(a!, b!));
  const start = now();
  let farthest = 0;
  for (let step = 0; step < steps; step++) {
    const before = now();
    contacts?.begin(STEP);
    engine.step(STEP);
    farthest = Math.max(farthest, ...now().map((place, i) => gap([place, before[i]!])));
  }
  const apart = gap(now()) - gap(start);
  contacts?.dispose();
  engine.dispose();
  return { farthest, apart };
}

/**
 * Four times in 600 rough matches a robot jumped by up to 13 cm within one step. Each time the engine
 * had taken the wrong side of a wheel guard, and this is one of the places.
 */
const WRONG_SIDE: Places = [
  {
    position: [-0.1631380170583725, -0.0010754168033599854, -1.3450223207473755],
    rotation: [
      0.00010194508649874479, 0.4572286605834961, 0.00023935949138831347, 0.8893491625785828,
    ],
  },
  {
    position: [-0.05787234008312225, -0.0008568465709686279, -0.9130249619483948],
    rotation: [
      7.639708201168105e-5, 0.005105888471007347, -0.0015264672692865133, -0.9999858140945435,
    ],
  },
];

test('no robot jumps out through the far side of the other one', async () => {
  // The engine still goes wrong here. If not, find a new place, or this tests nothing.
  expect((await meet(WRONG_SIDE, 1, false)).farthest).toBeGreaterThan(0.05);
  expect((await meet(WRONG_SIDE, 5)).farthest).toBeLessThan(0.006);
});

test('robots that really are deep in each other are still pushed apart', async () => {
  const beside = (z: number): Transform => ({ position: [0, 1, z], rotation: IDENTITY });
  const { apart } = await meet([beside(0), beside(0.375)], 5);
  expect(apart).toBeGreaterThan(0.01);
});
