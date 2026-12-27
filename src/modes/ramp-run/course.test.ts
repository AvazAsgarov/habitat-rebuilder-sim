import { describe, expect, test } from 'vitest';
import { ROBOTS } from '../../robots';
import { createWorld } from '../../sim';
import { IDLE, type WorldState } from '../../sim/types';
import { FIELD_SIZE, TEAMS } from '../../spec/field';
import { heldBy } from '../../rules/hands';
import { StateView } from '../../rules/state-view';
import { courseOf, crossing, rampRunSetup, wayDone, type Line } from './course';

const LINE: Line = { from: [-1, 2], to: [1, 2] };

describe('crossing a line', () => {
  test('tells how far along the step it is', () => {
    expect(crossing(LINE, [0, 1], [0, 5])).toBeCloseTo(0.25);
    expect(crossing(LINE, [0.5, 5], [-0.5, 1])).toBeCloseTo(0.75);
  });

  test('beside its ends it is not crossed', () => {
    expect(crossing(LINE, [0.9, 1], [0.9, 3])).toBeCloseTo(0.5);
    expect(crossing(LINE, [1.1, 1], [1.1, 3])).toBeNull();
    expect(crossing(LINE, [-1.1, 1], [-1.1, 3])).toBeNull();
    expect(crossing(LINE, [0, 1], [3, 3])).toBeNull();
  });

  test('a stop exactly on the line crosses it once, whichever way it goes on', () => {
    const count = (...stops: [number, number][]): number =>
      stops.slice(1).filter((stop, i) => crossing(LINE, stops[i]!, stop) !== null).length;
    expect(count([0, 1], [0, 2], [0, 3])).toBe(1);
    expect(count([0, 3], [0, 2], [0, 1])).toBe(1);
    expect(count([0, 2], [0, 2])).toBe(0);
  });
});

test('the course is the same for both teams, seen in a mirror', () => {
  const mirrored = ({ from, to }: Line): Line => ({
    from: [-from[0], from[1]],
    to: [-to[0], to[1]],
  });
  const [blue, red] = [courseOf('blue'), courseOf('red')];
  expect(red.start).toEqual(mirrored(blue.start));
  expect(red.turn).toEqual(mirrored(blue.turn));
});

describe.each(TEAMS)('the start for %s', (team) => {
  test.each(ROBOTS)('$name waits behind the line with all it can carry', async (robot) => {
    const world = await createWorld(rampRunSetup({ team, robotId: robot.id, seed: 1 }));
    const before = world.observe();
    for (let i = 0; i < 120; i++) world.step({ [team]: { ...IDLE, grip: true } });
    const after: WorldState = world.observe();
    world.dispose();
    expect(after.pieces).toHaveLength(robot.capacity);
    expect(heldBy(new StateView(after), team).size).toBe(robot.capacity);
    const line = courseOf(team).start.from[1];
    after.pieces.forEach(({ position }, i) => {
      const [x, y, z] = before.pieces[i]!.position;
      expect(Math.hypot(position[0] - x, position[1] - y, position[2] - z)).toBeLessThan(0.001);
      expect(position[2]).toBeGreaterThan(line);
    });
    for (const [x, z] of before.robots[0]!.footprint) {
      expect(Math.abs(x)).toBeLessThan(FIELD_SIZE / 2);
      expect(z).toBeGreaterThan(line);
    }
  });
});

test('the way home is done by driving and by turning, in whichever order', () => {
  const [out, home] = [Math.PI / 2, -Math.PI / 2];
  const at = (z: number, heading: number): number => wayDone(2, { x: 0, z, heading });
  expect(at(-0.3, out)).toBeCloseTo(0);
  // Whoever rolls on beyond the turn line has done nothing for the way home.
  expect(at(-0.9, out)).toBeCloseTo(0);
  expect(at(-0.3, home)).toBeGreaterThan(at(-0.3, 0));
  expect(at(-0.3, 0)).toBeCloseTo(at(-0.3, Math.PI));
  expect(at(0.7, out)).toBeGreaterThan(at(0.2, out));
  expect(at(0.7, home)).toBeCloseTo(at(-0.3, home) + at(0.7, out));
  expect(wayDone(1, { x: 0, z: 0.2, heading: out })).toBeCloseTo(0.5);
});
