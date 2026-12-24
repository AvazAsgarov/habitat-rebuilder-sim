import { expect, test } from 'vitest';
import { POSES, ROBOTS } from '../robots';
import { run } from './testing';
import { IDLE } from './types';
import { PhysicsWorld } from './world';

const SECONDS = 6;
/** Metres in a minute. Nobody sees that. */
const CREEP = 0.002;

test.each(ROBOTS)('a parked $name stays where it is in every ready position', async (robot) => {
  for (const pose of POSES) {
    const world = await PhysicsWorld.create({
      pieces: [],
      robots: [{ team: 'blue', robotId: robot.id, pose: { x: 0.6, z: 0.9, heading: 0 } }],
    });
    run(world, 2, { ...IDLE, pose });
    const before = world.observe().robots[0]!.position;
    run(world, SECONDS, IDLE);
    const after = world.observe().robots[0]!.position;
    const moved = Math.hypot(after[0] - before[0], after[2] - before[2]);
    expect(moved, pose).toBeLessThan((CREEP * SECONDS) / 60);
    world.dispose();
  }
});
