import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import { landingPoint } from '../robots/placing';
import { tiltAngle } from '../shared/math';
import { collect, loadAhead, Pilot, standing } from './testing';
import { PhysicsWorld } from './world';

const START = { x: -1, z: 1, heading: 0 };

/** Once with a perfect aim, once a little beside each piece. */
const spins = ROBOTS.flatMap((robot) =>
  (
    [
      { heading: 0, miss: [0, 0], turn: 0.5 },
      { heading: 1.4, miss: [-0.005, 0.002], turn: -0.5 },
    ] as const
  ).map((options) => ({ name: robot.name, robot, ...options })),
);

test.each(spins)(
  '$name keeps its full load through three fast turns, heading $heading',
  async ({ robot, heading, miss, turn }) => {
    const pose = { ...START, heading };
    const world = await PhysicsWorld.create({
      pieces: loadAhead(robot, pose),
      robots: [{ team: 'blue', robotId: robot.id, pose }],
    });
    const pilot = new Pilot(world);
    collect(pilot, robot, miss);
    // The driver program allows half power for turning: about 195 degrees per second.
    pilot.drive(5.6, 0, turn);
    pilot.wait(0.5);
    const { toolPoint } = pilot.robot;
    for (const { position, rotation } of world.observe().pieces) {
      expect(position[1]).toBeGreaterThan(toolPoint[1] - 0.02);
      expect(Math.hypot(position[0] - toolPoint[0], position[2] - toolPoint[2])).toBeLessThan(0.03);
      expect(tiltAngle(rotation)).toBeLessThan(0.2);
    }
    world.dispose();
  },
);

const landings = ROBOTS.flatMap((robot) =>
  (
    [
      ['block', 0, 0.05],
      ['block', 0.05, 0],
      ['cone', 0, 0.05],
      ['cone', -0.05, 0],
    ] as const
  ).map(([kind, ahead, aside]) => ({ name: robot.name, robot, kind, ahead, aside })),
);

test.each(landings)(
  '$name comes down on the edge of a $kind ($ahead, $aside) without harm',
  async ({ robot, kind, ahead, aside }) => {
    const x = START.x + landingPoint(robot)[0] + ahead;
    const world = await PhysicsWorld.create({
      pieces: [standing(kind, x, START.z + aside)],
      robots: [{ team: 'blue', robotId: robot.id, pose: START }],
    });
    let [moved, tilt, speed] = [0, 0, 0];
    const pilot = new Pilot(world, 'blue', () => {
      const { robots, pieces } = world.observe();
      const { position, rotation } = robots[0]!;
      moved = Math.max(moved, Math.hypot(position[0] - START.x, position[2] - START.z));
      tilt = Math.max(tilt, tiltAngle(rotation));
      speed = Math.max(speed, pieces[0]!.speed);
    });
    pilot.goTo('carry');
    pilot.goTo('pickup-block');
    pilot.setGrip(true);
    pilot.goTo('carry');
    // A turning roller on top of a piece is a driven wheel: it takes the tube over that piece.
    const { rolls } = robot.poses['pickup-block'];
    expect(moved).toBeLessThan(rolls ? 0.06 : 0.02);
    expect(Math.abs(pilot.robot.position[2] - START.z)).toBeLessThan(0.01);
    expect(Math.hypot(...pilot.robot.velocity)).toBeLessThan(0.01);
    expect(tilt).toBeLessThan(0.07);
    expect(speed).toBeLessThan(2);
    world.dispose();
  },
);
