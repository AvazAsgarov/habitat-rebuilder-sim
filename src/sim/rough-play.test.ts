import { expect, test } from 'vitest';
import { POSES, ROBOTS } from '../robots';
import { tiltAngle } from '../shared/math';
import { createRandom } from '../shared/random';
import { FIELD_SIZE, START_POSES } from '../spec/field';
import { fillNursery } from './nursery';
import { ROBOT } from './testing';
import type { RobotCommand } from './types';
import { PhysicsWorld } from './world';

const HALF = FIELD_SIZE / 2;

const games = ROBOTS.flatMap(({ id, name }) =>
  (id === ROBOT ? [1, 2, 3, 4] : [1, 2]).map((seed) => ({ id, name, seed })),
);

/** A minute of a driver who has no idea what he is doing, among all 36 pieces. */
test.each(games)(
  '$name: nothing explodes or leaves the field, seed $seed',
  async ({ id, seed }) => {
    const random = createRandom(seed);
    const world = await PhysicsWorld.create({
      pieces: fillNursery(random),
      robots: [{ team: 'blue', robotId: id, pose: START_POSES.blue }],
    });
    let fastest = 0;
    let lowest = Infinity;
    const observe = (): void => {
      const { pieces, robots } = world.observe();
      for (const { position, speed } of pieces) {
        fastest = Math.max(fastest, speed);
        lowest = Math.min(lowest, position[1]);
      }
      const [x, y, z] = robots[0]!.position;
      expect(Math.abs(x)).toBeLessThan(HALF);
      expect(Math.abs(z)).toBeLessThan(HALF);
      expect(y).toBeLessThan(0.5);
    };
    for (let second = 0; second < 60; second++) {
      const command: RobotCommand = {
        forward: random() * 2 - 0.8,
        turn: random() < 0.5 ? 0 : random() * 2 - 1,
        grip: random() < 0.5,
        jog: {},
        pose: null,
      };
      const pose = POSES[Math.floor(random() * POSES.length)]!;
      if (tiltAngle(world.observe().robots[0]!.rotation) > 1) world.rescue('blue');
      for (let i = 0; i < world.rate; i++) {
        world.step({ blue: { ...command, pose: i === 0 ? pose : null } });
        if (i % 6 === 0) observe();
      }
    }
    expect(world.returned).toBe(0);
    expect(fastest).toBeLessThan(4);
    expect(lowest).toBeGreaterThan(0.01);
    world.rescue('blue');
    for (let i = 0; i < 6 * world.rate; i++) world.step({});
    expect(tiltAngle(world.observe().robots[0]!.rotation)).toBeLessThan(0.02);
    world.dispose();
  },
);
