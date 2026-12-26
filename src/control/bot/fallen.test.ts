/** Fallen pieces fit into no stack, but every robot can carry them off its own side. */
import { expect, test } from 'vitest';
import { ROBOTS } from '../../robots';
import { sideAt } from '../../rules/zones';
import { fromAxisAngle, fromHeading, multiply } from '../../shared/math';
import type { PieceStart } from '../../sim/types';
import { PhysicsWorld } from '../../sim/world';
import { START_POSES } from '../../spec/field';
import { BLOCK, CONE, type PieceKind } from '../../spec/pieces';
import { createBot } from './index';

const RADIUS: Record<PieceKind, number> = { block: BLOCK.radius, cone: CONE.radius };

const lying = (kind: PieceKind, x: number, z: number, heading: number): PieceStart => ({
  kind,
  position: [x, RADIUS[kind] + 0.002, z],
  rotation: multiply(fromHeading(heading), fromAxisAngle([0, 0, 1], -Math.PI / 2)),
});

const cases = ROBOTS.flatMap(({ id, name }) =>
  (['block', 'cone'] as const).map((kind) => ({ id, name, kind })),
);

test.each(cases)(
  '$name puts a fallen $kind back into the nursery',
  async ({ id, kind }) => {
    const world = await PhysicsWorld.create({
      pieces: [lying(kind, 1.25, 0.8, 0.6)],
      robots: [{ team: 'red', robotId: id, pose: START_POSES.red }],
    });
    const bot = createBot({ team: 'red', robotId: id, skill: 'champion', seed: 1 });
    const side = () => {
      const [x, , z] = world.observe().pieces[0]!.position;
      return sideAt(x, z);
    };
    world.step({});
    expect(side()).toBe('red');
    for (let i = 0; i < 40 * world.rate; i++) {
      world.step({ red: bot.update(world.observe(), 1 / world.rate).command });
    }
    const [piece] = world.observe().pieces;
    expect(side()).toBeNull();
    expect(piece!.position[1]).toBeLessThan(0.1);
    world.dispose();
  },
  60_000,
);
