import { describe, expect, test } from 'vitest';
import { ROBOTS } from '../../robots';
import { createWorld } from '../../sim';
import type { WorldState } from '../../sim/types';
import { TEAMS } from '../../spec/field';
import { getMode } from '../list';
import type { Scene } from './scene';
import { setUp } from './scene';
import { SITUATIONS } from './situations';

const cases = SITUATIONS.flatMap(({ id, scene }) => ROBOTS.map((robot) => ({ id, scene, robot })));

/** The world when the clock starts, and one second later. */
async function look(scene: Scene, robotId: string, team: (typeof TEAMS)[number]) {
  const world = await createWorld(setUp(scene, { team, robotId, seed: 1 }));
  const first: WorldState = world.observe();
  for (let i = 0; i < world.rate; i++) world.step({});
  const second: WorldState = world.observe();
  world.dispose();
  return [first, second] as const;
}

describe.each(cases)('$id with $robot.name', ({ scene, robot }) => {
  test('stands still when the clock starts', async () => {
    const [first, second] = await look(scene, robot.id, 'blue');
    second.pieces.forEach(({ position: [x, y, z] }, i) => {
      const before = first.pieces[i]!.position;
      expect(Math.hypot(x - before[0], y - before[1], z - before[2])).toBeLessThan(0.0005);
    });
  });

  test('the robot holds what the scene says, up in the air', async () => {
    const [{ pieces, robots }] = await look(scene, robot.id, 'red');
    expect(robots[0]!.gripClosed).toBe(scene.robot.holds !== undefined);
    if (scene.robot.holds) {
      expect(pieces.at(-1)!.kind).toBe(scene.robot.holds);
      expect(pieces.at(-1)!.position[1]).toBeGreaterThan(0.15);
    }
  });
});

test('red has the same places as blue, in a mirror', () => {
  const { createSetup } = getMode('last-seconds');
  for (let seed = 1; seed <= SITUATIONS.length + 5; seed++) {
    const [blue, red] = TEAMS.map((team) => createSetup({ seed, team, robotId: ROBOTS[0]!.id }));
    blue!.pieces.forEach(({ position: [x, y, z] }, i) => {
      const [otherX, ...other] = red!.pieces[i]!.position;
      expect(otherX).toBeCloseTo(-x, 9);
      expect(other).toEqual([y, z]);
    });
    expect(red!.robots[0]!.pose.x).toBeCloseTo(-blue!.robots[0]!.pose.x, 9);
  }
});
