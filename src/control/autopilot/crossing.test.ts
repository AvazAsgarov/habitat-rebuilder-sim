/** How the automatic driver takes a load over the bumper. */
import { expect, test } from 'vitest';
import { getRobot, ROBOTS } from '../../robots';
import { collect, loadAhead, Pilot } from '../../sim/testing';
import { PhysicsWorld } from '../../sim/world';
import { BUMPER } from '../../spec/field';
import { follow } from './driving';
import { DEFAULTS } from './options';
import { Player } from './player';
import { inHand } from './sight';

const START = { x: -1, z: BUMPER.centerZ + 1.15, heading: Math.PI / 2 };
const BEHIND = BUMPER.centerZ - 0.55;

/** Takes the usual load at full speed over the bumper. */
async function cross(robotId: string, backwards: boolean) {
  const robot = getRobot(robotId);
  const world = await PhysicsWorld.create({
    pieces: loadAhead(robot, START),
    robots: [{ team: 'blue', robotId, pose: START }],
  });
  const pilot = new Pilot(world, 'blue');
  collect(pilot, robot);
  if (backwards) pilot.turnTo(-Math.PI / 2);
  const player = new Player(robot, 'blue', DEFAULTS);
  player.see(world.observe());
  const load = inHand(player).size;
  const drive = follow(player, [{ to: [START.x, BEHIND], backwards }]);
  let fastest = 0;
  for (let step = drive.next(); !step.done; step = drive.next()) {
    world.step({ blue: { ...player.send(step.value), grip: pilot.grip } });
    player.see(world.observe());
    const [x, , z] = player.own.velocity;
    if (Math.abs(player.stand.z - BUMPER.centerZ) < 0.1)
      fastest = Math.max(fastest, Math.hypot(x, z));
  }
  const [isOver, kept] = [player.stand.z < BUMPER.centerZ - 0.4, inHand(player).size];
  world.dispose();
  return { fastest, load, kept, isOver };
}

test.each(
  ROBOTS.flatMap(({ id, name }) => [false, true].map((backwards) => ({ id, name, backwards }))),
)('$name keeps its load on the bumper, backwards: $backwards', async ({ id, backwards }) => {
  const { fastest, load, kept, isOver } = await cross(id, backwards);
  expect(load).toBe(getRobot(id).capacity);
  expect(isOver, 'nobody has given up').toBe(true);
  expect(kept).toBe(load);
  // Only the tall claw makes the driver hold the slow key.
  if (id === 'tree-lifter') expect(fastest).toBeLessThan(0.6);
  else expect(fastest).toBeGreaterThan(1);
});
