import { describe, expect, test } from 'vitest';
import { add, fromAxisAngle, length, rotate, scale, type Vec3 } from '../../shared/math';
import { apply } from '../../shared/transform';
import { FOAM } from '../../spec/materials';
import { BLOCK, CONE } from '../../spec/pieces';
import { GRAVITY } from '../../spec/units';
import type { PieceStart } from '../types';
import type { SimBody } from './body';
import { ContactWatcher } from './contacts';
import { Dents } from './dents';
import { Engine, LAYER, loadJolt } from './engine';
import { addPiece } from './pieces';
import { box } from './shapes';
import { EngineSnapshot } from './snapshot';

const STEP = 1 / 120;
/** Half the angle at the tip. */
const SLOPE = Math.atan((CONE.radius - CONE.tipRadius) / CONE.height);
const PLATE = 0.02;

/** A plate lies on three pieces, like the frame of a robot. */
interface Press {
  readonly engine: Engine;
  readonly contacts: ContactWatcher;
  readonly dents: Dents;
  readonly pieces: readonly SimBody[];
  readonly plate: SimBody;
}

/** A cone on its side; its tip looks along x and the highest point of its edge is above x, z. */
function fallen(x: number, z: number): PieceStart {
  const rotation = fromAxisAngle([0, 0, 1], -Math.PI / 2 - SLOPE);
  const [edge] = rotate(rotation, [-CONE.radius, -CONE.height / 2, 0]);
  const height = ((CONE.radius + CONE.tipRadius) / 2) * Math.cos(SLOPE);
  return { kind: 'cone', position: [x - edge, height, z], rotation };
}

const flat = (x: number, z: number): PieceStart => ({
  kind: 'block',
  position: [x, BLOCK.height / 2, z],
  rotation: [0, 0, 0, 1],
});

/** Each of them carries a third of the plate. */
const CORNERS = [
  [-0.05, -0.12],
  [-0.05, 0.12],
  [0.1, 0],
] as const;

async function press(make: (x: number, z: number) => PieceStart, mass: number): Promise<Press> {
  const engine = new Engine(await loadJolt());
  engine.add({
    ref: 'mat',
    shape: box(engine, [2, 0.1, 2]),
    layer: LAYER.ground,
    surface: 'mat',
    position: [0, -0.05, 0],
  });
  const starts = CORNERS.map(([x, z]) => make(x, z));
  const pieces = starts.map((start, id) => addPiece(engine, start, id));
  const plate = engine.add({
    ref: 'robot:blue:drivetrain',
    shape: box(engine, [0.4, PLATE, 0.4]),
    layer: LAYER.blue,
    surface: 'aluminium',
    position: [0, topOf(starts[0]!.kind) + PLATE / 2, 0],
    mass,
    pressedMass: 0.25,
  });
  const dents = new Dents(new Map(pieces.map((body, id) => [body, starts[id]!.kind])));
  return { engine, contacts: new ContactWatcher(engine, dents), dents, pieces, plate };
}

const topOf = (kind: PieceStart['kind']): number =>
  kind === 'block' ? BLOCK.height : 2 * CONE.radius * Math.cos(SLOPE);

function run({ engine, contacts }: Press, steps: number): void {
  for (let i = 0; i < steps; i++) {
    contacts.begin(STEP);
    engine.step(STEP);
    contacts.end();
  }
}

const DOWN: Vec3 = [0, -1, 0];
const depths = ({ dents, pieces }: Press): number[] =>
  pieces.map((piece) => dents.depth(piece, DOWN));
const underside = ({ plate }: Press): number => plate.position[1] - PLATE / 2;

/** Lifts the plate off. */
function lift(world: Press): void {
  const { engine, plate } = world;
  engine.place(plate, { position: add(plate.position, [0, 1, 0]), rotation: plate.rotation });
}

function close({ contacts, engine }: Press): void {
  contacts.dispose();
  engine.dispose();
}

describe('foam under a robot', () => {
  test('a fallen cone gives way by some millimetres, with more weight by more', async () => {
    const sunk: number[] = [];
    for (const mass of [2, 6]) {
      const world = await press(fallen, mass);
      run(world, 120);
      // The edge of a cone carries about 9 N per millimetre: see the physics notes.
      const expected = (mass * GRAVITY) / 3 / 9_000;
      for (const depth of depths(world)) {
        expect(depth).toBeGreaterThan(expected * 0.8);
        expect(depth).toBeLessThan(expected * 1.2);
      }
      sunk.push(topOf('cone') - underside(world));
      expect(sunk.at(-1)!).toBeCloseTo(depths(world)[2]!, 3);
      close(world);
    }
    expect(sunk[1]!).toBeGreaterThan(sunk[0]! * 2);
  });

  test('a flat block hardly gives way', async () => {
    const world = await press(flat, 6);
    run(world, 120);
    for (const depth of depths(world)) {
      expect(depth).toBeGreaterThan(0.0002);
      expect(depth).toBeLessThan(0.001);
    }
    close(world);
  });

  test('it springs back, but a part of the dent stays', async () => {
    const world = await press(fallen, 6);
    run(world, 120);
    const pressed = depths(world);
    lift(world);
    run(world, 30);
    depths(world).forEach((depth, i) => {
      expect(depth / pressed[i]!).toBeCloseTo(FOAM.cone.keeps, 1);
    });
    close(world);
  });

  test('the piece itself keeps its size and place', async () => {
    const world = await press(flat, 6);
    run(world, 60);
    lift(world);
    run(world, 30);
    for (const piece of world.pieces) {
      expect(piece.position[1]).toBeCloseTo(BLOCK.height / 2, 3);
    }
    close(world);
  });

  test.each([
    ['cone', fallen],
    ['block', flat],
  ] as const)(
    'the dent of a %s lies where it is pressed, and points into the foam',
    async (kind, make) => {
      const world = await press(make, 6);
      run(world, 120);
      world.pieces.forEach((piece, i) => {
        const { at, now } = world.dents.of(piece);
        const [x, y, z] = apply(piece.transform, at);
        const [cornerX, cornerZ] = CORNERS[i]!;
        // The plate covers the whole upper side of a block, but only the edge of a cone.
        const reach = kind === 'cone' ? 0.005 : BLOCK.radius;
        expect(Math.hypot(x - cornerX, z - cornerZ)).toBeLessThan(reach);
        expect(Math.abs(y - topOf(kind))).toBeLessThan(0.001);
        const [, down] = rotate(piece.rotation, now);
        expect(down / -length(now)).toBeGreaterThan(0.99);
      });
      close(world);
    },
  );

  test('a moment in the middle of the press has the same future again', async () => {
    const world = await press(fallen, 6);
    const { engine, contacts, dents, plate, pieces } = world;
    run(world, 6);
    const pressed = depths(world);
    const moment = {
      engine: new EngineSnapshot(engine),
      touched: contacts.save(),
      dents: dents.save(),
    };
    const future = () => {
      run(world, 60);
      return JSON.stringify([plate, ...pieces].map(({ transform }) => transform));
    };
    const first = future();
    expect(depths(world)[0]!).toBeGreaterThan(pressed[0]! * 1.1);
    moment.engine.restore();
    contacts.load(moment.touched);
    dents.load(moment.dents);
    expect(depths(world)).toEqual(pressed);
    expect(future()).toBe(first);
    moment.engine.release();
    close(world);
  });

  test('a dent on one side is none on the other', async () => {
    const world = await press(fallen, 6);
    run(world, 120);
    for (const piece of world.pieces) {
      expect(world.dents.depth(piece, scale(DOWN, -1))).toBe(0);
    }
    close(world);
  });
});
