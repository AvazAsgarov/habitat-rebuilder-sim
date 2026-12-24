/** Whatever got into the tube also has to come out of it. */
import { expect, test } from 'vitest';
import { getRobot } from '../robots';
import { landingPoint } from '../robots/placing';
import { BLOCK } from '../spec/pieces';
import { Pilot, standing } from './testing';
import type { PieceStart } from './types';
import { PhysicsWorld } from './world';

const START = { x: -1, z: 1, heading: 0 };

test('a cone falls out of the tube again after a block on its edge has pushed it up', async () => {
  const robot = getRobot('roller-tube');
  const ahead = START.x + landingPoint(robot)[0] + 0.03;
  // Its flat sides look left and right, so both rollers get hold of it.
  const onItsEdge: PieceStart = {
    kind: 'block',
    position: [ahead + 0.2, BLOCK.radius, START.z],
    rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2],
  };
  const world = await PhysicsWorld.create({
    pieces: [standing('cone', ahead, START.z), onItsEdge, standing('block', ahead + 0.4, START.z)],
    robots: [{ team: 'blue', robotId: robot.id, pose: START }],
  });
  const pilot = new Pilot(world);
  const above = (id: number) => world.observe().pieces[id]!.position[1] - pilot.robot.toolPoint[1];
  pilot.goTo('carry');
  pilot.pick(0);
  pilot.pick(1);
  expect(above(1)).toBeGreaterThan(0);
  expect(above(0)).toBeGreaterThan(above(1) + BLOCK.radius);
  // One more block below the other two presses with all that the rollers have.
  pilot.pick(2);
  pilot.goTo('pickup-block');
  pilot.setGrip(false);
  pilot.goTo('carry');
  for (const id of [0, 1, 2]) expect(above(id)).toBeLessThan(0);
  world.dispose();
});
