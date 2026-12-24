import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import { tiltAngle } from '../shared/math';
import { CONTAINER, CONTAINER_SPOTS } from '../spec/field';
import { BLOCK, CONE } from '../spec/pieces';
import { Pilot, standing } from './testing';
import { PhysicsWorld } from './world';

test.each(ROBOTS)('$name builds a whole tree in a container by its recipe', async (robot) => {
  const [x, , z] = CONTAINER_SPOTS[1]!.position;
  const world = await PhysicsWorld.create({
    pieces: [
      standing('block', x, z + 0.49),
      standing('block', x - 0.35, z + 0.74),
      standing('cone', x + 0.4, z + 0.79),
    ],
    robots: [{ team: 'blue', robotId: robot.id, pose: { x, z: z + 0.94, heading: Math.PI / 2 } }],
  });
  const pilot = new Pilot(world);
  pilot.goTo('carry');
  const waiting = { block: [0, 1], cone: [2] };
  for (const step of robot.recipe) {
    if (step.over === 'container') {
      pilot.park([x, z + 0.75]);
      pilot.follow(step, [x, z]);
    } else {
      const { position } = world.observe().pieces[waiting[step.over].shift()!]!;
      pilot.follow(step, [position[0], position[2]]);
    }
  }
  pilot.wait(2);
  const { pieces, contacts } = world.observe();
  const heights = [BLOCK.height / 2, BLOCK.height * 1.5, BLOCK.height * 2 + CONE.height / 2];
  const tree = [...pieces].sort((one, other) => one.position[1] - other.position[1]);
  expect(tree.map(({ kind }) => kind)).toEqual(['block', 'block', 'cone']);
  tree.forEach(({ position, rotation, speed }, level) => {
    expect(Math.abs(position[1] - CONTAINER.floor - heights[level]!)).toBeLessThan(0.002);
    expect(Math.hypot(position[0] - x, position[2] - z)).toBeLessThan(0.02);
    expect(tiltAngle(rotation)).toBeLessThan(0.02);
    expect(speed).toBeLessThan(0.002);
  });
  const touching = contacts.map(({ a, b }) => [a, b]).filter((pair) => /piece/.test(`${pair}`));
  const [first, second, cone] = tree.map(({ id }) => `piece:${id}`);
  expect(touching.map((pair) => [...pair].sort()).sort()).toEqual(
    [['container:blue:1:floor', first], [first, second].sort(), [second, cone].sort()].sort(),
  );
  expect(world.returned).toBe(0);
  world.dispose();
});
