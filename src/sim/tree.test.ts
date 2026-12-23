import { expect, test } from 'vitest';
import { tiltAngle } from '../shared/math';
import { CONTAINER, CONTAINER_SPOTS } from '../spec/field';
import { BLOCK, CONE } from '../spec/pieces';
import { Pilot, ROBOT, standing } from './testing';
import { PhysicsWorld } from './world';

test('builds a whole tree in a container by commands alone', async () => {
  const [x, , z] = CONTAINER_SPOTS[1]!.position;
  const world = await PhysicsWorld.create({
    pieces: [
      standing('block', x, z + 0.49),
      standing('block', x - 0.35, z + 0.74),
      standing('cone', x + 0.4, z + 0.79),
    ],
    robots: [{ team: 'blue', robotId: ROBOT, pose: { x, z: z + 0.94, heading: Math.PI / 2 } }],
  });
  const pilot = new Pilot(world);
  pilot.goTo('carry');
  (['place-1', 'place-2', 'place-cone'] as const).forEach((pose, id) => {
    pilot.pick(id);
    pilot.park([x, z + 0.75]);
    pilot.place([x, z], pose);
  });
  pilot.wait(2);
  const { pieces, contacts } = world.observe();
  const heights = [BLOCK.height / 2, BLOCK.height * 1.5, BLOCK.height * 2 + CONE.height / 2];
  pieces.forEach(({ position, rotation, speed }, id) => {
    expect(Math.abs(position[1] - CONTAINER.floor - heights[id]!)).toBeLessThan(0.002);
    expect(Math.hypot(position[0] - x, position[2] - z)).toBeLessThan(0.02);
    expect(tiltAngle(rotation)).toBeLessThan(0.02);
    expect(speed).toBeLessThan(0.002);
  });
  expect(contacts.filter(({ a, b }) => `${a} ${b}`.includes('piece'))).toEqual([
    { a: 'container:blue:1:floor', b: 'piece:0' },
    { a: 'piece:0', b: 'piece:1' },
    { a: 'piece:1', b: 'piece:2' },
  ]);
  expect(world.returned).toBe(0);
  world.dispose();
});
