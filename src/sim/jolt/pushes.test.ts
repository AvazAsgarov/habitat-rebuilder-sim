import { afterEach, beforeEach, expect, test } from 'vitest';
import type { Vec3 } from '../../shared/math';
import { GRAVITY } from '../../spec/units';
import type { SimBody } from './body';
import { Engine, LAYER, loadJolt } from './engine';
import { PushReader } from './pushes';
import { box, cylinder } from './shapes';

const STEP = 1 / 120;
const MASS = 2;
const SIZE = 0.1;
let engine: Engine;
let reader: PushReader;
let floor: SimBody;

beforeEach(async () => {
  engine = new Engine(await loadJolt());
  floor = engine.add({
    ref: 'mat',
    shape: box(engine, [2, SIZE, 2]),
    layer: LAYER.ground,
    surface: 'mat',
    position: [0, -SIZE / 2, 0],
  });
});
afterEach(() => {
  reader.dispose();
  engine.dispose();
});

function cube(at: Vec3): SimBody {
  const shape = box(engine, [SIZE, SIZE, SIZE]);
  const [layer, surface] = [LAYER.blue, 'plastic'] as const;
  return engine.add({ ref: 'piece:0', shape, layer, surface, position: at, mass: MASS });
}

const run = (steps: number): void => {
  for (let i = 0; i < steps; i++) engine.step(STEP);
};

// When another version of the engine writes its state in another order, this test fails first.
test('reads the weight of every body that lies on the floor, and the way it is pushed', () => {
  const bodies = [cube([0, SIZE / 2, 0]), cube([0.5, SIZE / 2, 0]), cube([0, SIZE / 2, 0.5])];
  reader = new PushReader(engine);
  run(60);
  const pushes = reader.read((one) => one === floor, STEP);
  expect(pushes.map(({ second }) => second).sort((a, b) => a.index - b.index)).toEqual(bodies);
  for (const { first, direction, impulse } of pushes) {
    expect(first).toBe(floor);
    expect(direction[1]).toBeCloseTo(1, 4);
    expect(impulse / STEP / (MASS * GRAVITY)).toBeCloseTo(1, 2);
  }
});

test('tells only about the bodies it is asked for', () => {
  const wanted = cube([0, SIZE / 2, 0]);
  cube([0.5, SIZE / 2, 0]);
  reader = new PushReader(engine);
  run(10);
  const pushes = reader.read((_, other) => other === wanted, STEP);
  expect(pushes.map(({ second }) => second)).toEqual([wanted]);
  expect(reader.read(() => false, STEP)).toEqual([]);
});

test('knows the way of a push on a fast wheel, which has turned since', () => {
  const wheel = engine.add({
    ref: 'robot:blue:drivetrain',
    shape: cylinder(engine, SIZE, SIZE),
    layer: LAYER.blue,
    surface: 'wheel',
    position: [0, SIZE, 0],
    rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2],
    mass: MASS,
  });
  reader = new PushReader(engine);
  wheel.native.SetAngularVelocity(engine.vector([0, 0, 40]));
  run(5);
  const [push] = reader.read(() => true, STEP);
  expect(Math.abs(wheel.spin[2])).toBeGreaterThan(5);
  expect(push!.direction[1]).toBeGreaterThan(0.9999);
});
