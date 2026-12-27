import { afterAll, describe, expect, test } from 'vitest';
import { ROBOTS } from '../../robots';
import { toolPointIn } from '../../robots/placing';
import { scene, type Scene } from '../../rules/testing/scene';
import { fromHeading } from '../../shared/math';
import { PhysicsWorld } from '../../sim/world';
import { CONTAINER_SPOTS } from '../../spec/field';
import { degrees } from '../../spec/units';
import { ArmDriver } from '../index';
import type { Action } from '../types';
import { ContainerWatch } from './container';

const DT = 1 / 120;

/** Its hand is in a container and touches the wall, or it is free. `away` is in inches. */
const atContainer = (touches = true, away = 0): Scene => {
  const look = scene().robot('blue', 12, 20 + away, { heading: 90 });
  return touches ? look.touch('container:blue:0:wall', 'robot:blue:mechanism') : look;
};

function after(watch: ContainerWatch, seconds: number, look = atContainer(), backsOff = true) {
  const state = look.state();
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    watch.update(state, state.robots[0]!, backsOff, DT);
  }
  return watch.needsHelp;
}

describe('a robot whose hand is still in the container', () => {
  test('gets the hint after two seconds of backing off', () => {
    const watch = new ContainerWatch();
    expect(after(watch, 1.9)).toBe(false);
    expect(after(watch, 0.2)).toBe(true);
  });

  test('hears nothing while it builds: with short moves back, or with the hand free', () => {
    const watch = new ContainerWatch();
    for (let i = 0; i < 5; i++) {
      expect(after(watch, 1)).toBe(false);
      expect(after(watch, 0.1, atContainer(), false)).toBe(false);
    }
    expect(after(new ContainerWatch(), 5, atContainer(false))).toBe(false);
  });

  test('hears nothing while it gets away', () => {
    const watch = new ContainerWatch();
    for (let i = 0; i < 12; i++) expect(after(watch, 0.5, atContainer(true, 2.5 * i))).toBe(false);
  });

  test('keeps the hint until the hand is out', () => {
    const watch = new ContainerWatch();
    after(watch, 2.1);
    expect(after(watch, 2, atContainer(), false)).toBe(true);
    expect(after(watch, 0.9, atContainer(false))).toBe(true);
    expect(after(watch, 0.2, atContainer(false))).toBe(false);
  });

  test('goes on from a saved moment as if nothing had happened', () => {
    const watch = new ContainerWatch();
    after(watch, 1.9);
    const later = new ContainerWatch();
    later.restore(watch.save());
    expect(after(later, 0.2)).toBe(true);
  });
});

describe('in the real world', () => {
  const worlds: PhysicsWorld[] = [];
  afterAll(() => worlds.forEach((world) => world.dispose()));

  // The slanted wall lifts the light arm of Class Bot Plus out. It holds the lift of the others.
  test.each(ROBOTS)('$name gets away with a low hand, or hears why not', async (robot) => {
    const spot = CONTAINER_SPOTS.find(({ team, index }) => team === 'blue' && index === 1)!;
    const [x, , z] = spot.position;
    const pose = { x, z: z + toolPointIn(robot, 'place-1')[0], heading: degrees(90) };
    const world = await PhysicsWorld.create({
      pieces: [],
      robots: [{ team: 'blue', robotId: robot.id, pose: { ...pose, z: pose.z + 0.4 } }],
    });
    worlds.push(world);
    const driver = new ArmDriver(robot, 'easy', 'normal');
    const watch = new ContainerWatch();
    const run = (seconds: number, held: Action[], pressed: Action[] = []): number => {
      const [, , before] = world.observe().robots[0]!.position;
      for (let i = 0; i < seconds * world.rate; i++) {
        const state = world.observe();
        const input = { held: new Set(held), pressed: new Set(i === 0 ? pressed : []) };
        world.step({ blue: driver.update(input, state.robots[0]!, DT) });
        watch.update(state, state.robots[0]!, held.includes('back'), DT);
      }
      return world.observe().robots[0]!.position[2] - before;
    };
    run(1.5, [], ['pose:carry']);
    world['robots'][0]!.body.carry(
      { position: [x, 0, pose.z], rotation: fromHeading(pose.heading) },
      [],
    );
    run(1.5, [], ['pose:place-1']);
    expect(watch.needsHelp).toBe(false);
    const isFree = run(3.5, ['back']) > 0.5;
    expect(watch.needsHelp).toBe(!isFree);
    if (isFree) return;
    run(1.5, [], ['pose:carry']);
    expect(run(2, ['back'])).toBeGreaterThan(0.5);
    expect(watch.needsHelp).toBe(false);
  });
});
