import { describe, expect, test } from 'vitest';
import { ROBOTS } from '../../robots';
import { createWorld } from '../../sim';
import type { WorldState } from '../../sim/types';
import { PLAN, rectToWorld, TEAMS } from '../../spec/field';
import { courseOf, crossing, rampRunSetup, type Line } from './course';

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
  test.each(ROBOTS)('$name stands in its Starting Plot, and nothing moves', async ({ id }) => {
    const world = await createWorld(rampRunSetup({ team, robotId: id, seed: 1 }));
    const before = world.observe();
    for (let i = 0; i < 120; i++) world.step({});
    const after: WorldState = world.observe();
    world.dispose();
    after.pieces.forEach(({ position }, i) => {
      const [x, y, z] = before.pieces[i]!.position;
      expect(Math.hypot(position[0] - x, position[1] - y, position[2] - z)).toBeLessThan(0.0005);
      // The start line lies ahead of the whole load.
      expect(position[2]).toBeGreaterThan(courseOf(team).start.from[1]);
    });
    const plot = rectToWorld(team === 'blue' ? PLAN.bluePlot : PLAN.redPlot);
    for (const [x, z] of before.robots[0]!.footprint) {
      expect(x).toBeGreaterThan(plot.minX);
      expect(x).toBeLessThan(plot.maxX);
      expect(z).toBeGreaterThan(plot.minZ);
      expect(z).toBeLessThan(plot.maxZ);
    }
  });
});
