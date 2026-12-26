import { expect, test } from 'vitest';
import { getRobot } from '../../robots';
import { PhysicsWorld } from '../../sim/world';
import type { StartPose } from '../../spec/field';
import { DEFAULTS } from '../autopilot/options';
import { Player } from '../autopilot/player';
import { Survey } from './survey';
import { wayOut } from './way-out';

const ROBOT = getRobot('tree-lifter');

async function wayFrom(own: StartPose, other: StartPose) {
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [
      { team: 'red', robotId: ROBOT.id, pose: own },
      { team: 'blue', robotId: ROBOT.id, pose: other },
    ],
  });
  const player = new Player(ROBOT, 'red', DEFAULTS);
  player.see(world.observe());
  world.dispose();
  const thoughts = wayOut(player);
  let step = thoughts.next();
  while (!step.done) step = thoughts.next();
  return { way: step.value, survey: new Survey(player, { isNarrow: true }), stand: player.stand };
}

const LOOKS_AT_CONTAINERS = Math.PI / 2;

test('gets out from between the wall and another robot with short moves', async () => {
  const own = { x: 1.52, z: 0.95, heading: LOOKS_AT_CONTAINERS };
  const other = { x: 0.8, z: 1.05, heading: LOOKS_AT_CONTAINERS };
  const { way, survey, stand } = await wayFrom(own, other);
  expect(survey.hasRoomToTurn(stand)).toBe(false);
  expect(way!.length).toBeGreaterThan(1);
  const [x, z] = way!.at(-1)!.to;
  expect(survey.hasRoomToTurn({ x, z, heading: stand.heading })).toBe(true);
});

test('knows when a place is too narrow', async () => {
  const own = { x: 1.52, z: 0.95, heading: Math.PI };
  const other = { x: 0.9, z: 1.05, heading: LOOKS_AT_CONTAINERS };
  expect((await wayFrom(own, other)).way).toBeNull();
});
