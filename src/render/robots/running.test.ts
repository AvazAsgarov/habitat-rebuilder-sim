import { Mesh, Vector3, type BufferGeometry } from 'three';
import { expect, test } from 'vitest';
import { getRobot, ROBOTS } from '../../robots/index';
import { robotBuilder } from './index';
import { runChain } from './running';
import type { Run } from './types';

/** Radius of the sprockets of the wheels in metres. */
const SPROCKET = 0.0125;

/**
 * Tells how far the upper run of a chain has gone ahead, along x, after a turn of what it runs with.
 * `isPart` chooses a chain when the shape has two of them.
 */
function wayOfTop(shape: BufferGeometry, run: Run, isPart = (_x: number) => true) {
  const mesh = new Mesh(shape);
  const { position } = shape.attributes;
  const start = (i: number): Vector3 => new Vector3().fromBufferAttribute(position!, i);
  const moved = (i: number, ...shares: number[]): Vector3 => {
    mesh.morphTargetInfluences = shares;
    return mesh.getVertexPosition(i, start(i)).sub(start(i));
  };
  // There the chain is straight between two sprockets.
  const top = Array.from({ length: position!.count }, (_, i) => i)
    .filter((i) => isPart(start(i).x))
    .filter(
      (i) =>
        moved(i, 0, 1)
          .sub(moved(i, 1, 0).multiplyScalar(2))
          .length() < 1e-6,
    )
    .reduce((best, i) => (start(i).y > start(best).y ? i : best));
  // The picture repeats itself after two links.
  const pair = moved(top, 0, 1);
  expect(pair.length()).toBeCloseTo(0.0127, 3);
  const ahead = pair.clone().multiplyScalar(Math.sign(pair.x)).normalize();
  return (angle: number): number => {
    runChain(mesh, run, angle);
    const way = moved(top, ...mesh.morphTargetInfluences!).dot(ahead);
    return (way + pair.length()) % pair.length();
  };
}

test.each(ROBOTS.map(({ id }) => id))('the chains of %s run with their wheels', (id) => {
  const robot = getRobot(id);
  const { fittings, fitting } = robotBuilder(id)(robot, 'blue');
  for (const side of ['left-chain', 'right-chain'] as const) {
    const run = fitting[side]!.run!;
    const wheel = robot.wheels.find((one) => one.id === run.by)!;
    expect(Math.sign(wheel.at[2])).toBe(side === 'left-chain' ? -1 : 1);
    expect(fitting[`${side} broken`]!.run).toBeUndefined();

    const wayOf = wayOfTop(fittings[side]!(), run);
    // A wheel that rolls forward turns against the angles of the maths book.
    for (const turn of [0.02, 0.1, 0.3, 0.8]) {
      expect(Math.abs(wayOf(-turn) / (turn * SPROCKET) - 1)).toBeLessThan(0.05);
    }
    // It goes on in the same way after many turns.
    expect(wayOf(-14 * Math.PI - 0.1)).toBeCloseTo(wayOf(-0.1), 6);
  }
});

test('both chains of the rollers run with their gears', () => {
  const robot = getRobot('roller-tube');
  const { fittings, fitting, gearing } = robotBuilder(robot.id)(robot, 'blue');
  const { run } = fitting['drive-chains']!;
  const middle = robot.gripper.toolPoint[0];
  for (const [id, side] of [
    ['drive-front', 1],
    ['drive-back', -1],
  ] as const) {
    const gear = gearing[id]!;
    expect(Math.sign(gear.at[0] - middle)).toBe(side);
    expect(gear.by).toBe(run!.by);
    const wayOf = wayOfTop(fittings['drive-chains']!(), run!, (x) => (x - middle) * side > 0);
    // What stands on a shaft turns with it: the top goes ahead when the angle falls.
    for (const turn of [0.1, -0.1]) {
      const way = -turn * gear.ratio * 0.0103;
      expect(Math.abs(wayOf(turn) - (way > 0 ? way : way + 0.0127))).toBeLessThan(0.0004);
    }
  }
});
