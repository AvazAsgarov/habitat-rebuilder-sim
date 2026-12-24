import { Mesh } from 'three';
import { expect, test } from 'vitest';
import { getRobot, ROBOTS } from '../../robots/index';
import { robotBuilder } from './index';
import { runChain } from './running';

test.each(ROBOTS.map(({ id }) => id))('the chains of %s run with their wheels', (id) => {
  const robot = getRobot(id);
  const { fittings, fitting } = robotBuilder(id)(robot, 'blue');
  for (const side of ['left-chain', 'right-chain'] as const) {
    const run = fitting[side]!.run!;
    expect(Math.sign(robot.wheels[run.wheel]!.at[2])).toBe(side === 'left-chain' ? -1 : 1);
    expect(fitting[`${side} broken`]!.run).toBeUndefined();

    const mesh = new Mesh(fittings[side]!());
    const { position } = mesh.geometry.attributes;
    const top = Array.from({ length: position!.count }, (_, i) => i).reduce((best, i) =>
      position!.getY(i) > position!.getY(best) ? i : best,
    );
    const xAt = (...shares: number[]): number => {
      mesh.morphTargetInfluences = shares;
      const at = mesh.position.clone().fromBufferAttribute(position!, top);
      return mesh.getVertexPosition(top, at).x;
    };
    // The picture repeats itself after two links.
    const pair = Math.abs(xAt(0, 1) - xAt(0, 0));
    expect(pair).toBeCloseTo(0.0127, 3);
    /** How far the top of the chain has gone ahead after this turn of the wheel. */
    const wayOf = (angle: number): number => {
      runChain(mesh, run, angle);
      const x = xAt(...mesh.morphTargetInfluences!) - position!.getX(top);
      return (x + pair) % pair;
    };
    // A wheel that rolls forward turns against the angles of the maths book: its top goes ahead,
    // as far as the rim of a sprocket of 12.5 mm.
    for (const turn of [0.02, 0.1, 0.3]) {
      const share = wayOf(-turn) / (turn * 0.0125);
      expect(share).toBeGreaterThan(0.9);
      expect(share).toBeLessThan(1.25);
    }
    // It goes on in the same way after many turns.
    expect(wayOf(-14 * Math.PI - 0.1)).toBeCloseTo(wayOf(-0.1), 6);
  }
});
