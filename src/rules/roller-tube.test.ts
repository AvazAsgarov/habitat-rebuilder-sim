/** Roller Tube is the only robot that can take in more than it may. The referee has to notice. */
import { expect, test } from 'vitest';
import { getRobot } from '../robots';
import { landingPoint } from '../robots/placing';
import { collect, loadAhead, Pilot, standing } from '../sim/testing';
import { PhysicsWorld } from '../sim/world';
import { Referee } from './index';

const robot = getRobot('roller-tube');
const START = { x: -1, z: 1, heading: 0 };
const spin = (pilot: Pilot): number => pilot.robot.joints['roller-front']!.position;

test('three pieces in the tube are fine, the fourth one costs a penalty', async () => {
  const fourth = START.x + landingPoint(robot)[0] + 0.03 + 3 * 0.16;
  const world = await PhysicsWorld.create({
    pieces: [...loadAhead(robot, START), standing('block', fourth, START.z)],
    robots: [{ team: 'blue', robotId: robot.id, pose: START }],
  });
  const referee = new Referee({ treeValue: 140 });
  const penalties: string[] = [];
  const pilot = new Pilot(world, 'blue', () => {
    for (const { rule } of referee.update(world.observe())) penalties.push(rule);
  });
  collect(pilot, robot);
  expect(referee.heldPieces(world.observe(), 'blue').size).toBe(3);
  expect(penalties).toEqual([]);
  pilot.follow(robot.recipe[1]!, [fourth, START.z]);
  expect(referee.heldPieces(world.observe(), 'blue').size).toBe(4);
  expect(penalties).toEqual(['P-CARRY']);
  world.dispose();
});

test('the rollers turn only while the tube is down and closed', async () => {
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [{ team: 'blue', robotId: robot.id, pose: START }],
  });
  const pilot = new Pilot(world);
  const turned = (seconds: number): number => {
    const before = spin(pilot);
    pilot.wait(seconds);
    return Math.abs(spin(pilot) - before);
  };
  pilot.setGrip(true);
  expect(turned(1), 'closed, before the first move').toBeLessThan(0.05);
  pilot.goTo('pickup-block');
  expect(turned(1), 'down and closed').toBeGreaterThan(8);
  pilot.setGrip(false);
  expect(turned(1), 'down and open').toBeLessThan(0.05);
  pilot.setGrip(true);
  pilot.goTo('carry');
  expect(turned(1), 'up again').toBeLessThan(0.05);
  world.dispose();
});

test.each([0.05, 0.03, -0.05])(
  'the rollers pull the tube over a block that is %f m too far ahead, and then it stops',
  async (ahead) => {
    const x = START.x + landingPoint(robot)[0] + ahead;
    const world = await PhysicsWorld.create({
      pieces: [standing('block', x, START.z)],
      robots: [{ team: 'blue', robotId: robot.id, pose: START }],
    });
    const pilot = new Pilot(world);
    pilot.goTo('carry');
    pilot.goTo('pickup-block');
    pilot.setGrip(true);
    pilot.wait(1.5);
    const moved = pilot.robot.position[0] - START.x;
    expect(Math.abs(moved - ahead)).toBeLessThan(0.02);
    pilot.wait(2);
    expect(Math.abs(pilot.robot.position[0] - START.x - moved)).toBeLessThan(0.005);
    pilot.goTo('carry');
    expect(new Referee({ treeValue: 140 }).heldPieces(world.observe(), 'blue').size).toBe(1);
    world.dispose();
  },
);
