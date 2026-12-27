import { createHash } from 'node:crypto';
import type { BufferGeometry } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { robotBuilder } from './index';
import { RobotShelf, type DrawnRobot } from './shelf';
import { getRobot, ROBOTS } from '../../robots/index';
import { chainOf } from '../../sim/robot/chains';
import { DRAWN } from '../testing/drawn';

const [first, second] = ROBOTS as [(typeof ROBOTS)[number], (typeof ROBOTS)[number]];

/** Sum of the light that arrives at all corners: less when the soft shade is there. */
const light = ({ parts, wheels, gears, fittings }: DrawnRobot): number => {
  let sum = 0;
  for (const shape of Object.values({ ...parts, ...wheels, ...gears, ...fittings })) {
    const surface = shape.getAttribute('surface');
    for (let i = 0; i < surface.count; i++) sum += surface.getZ(i);
  }
  return sum;
};
const finished = (robotId: string): number => {
  const shelf = new RobotShelf();
  shelf.finish(robotId, 'blue');
  return light(shelf.get(robotId, 'blue'));
};

describe('robot shelf', () => {
  it('gives a complete robot at once, and the same one again later', () => {
    const shelf = new RobotShelf();
    const look = shelf.get(first.id, 'blue');
    expect(Object.keys(look.parts)).toEqual(first.parts.map(({ id }) => id));
    expect(Object.keys(look.wheels)).toEqual(first.wheels.map(({ id }) => id));
    expect(Object.keys(look.gears)).toEqual(Object.keys(look.gearing));
    expect(Object.keys(look.fittings)).toEqual(Object.keys(look.fitting));
    expect(shelf.get(first.id, 'blue')).toBe(look);
    expect(shelf.get(first.id, 'red')).not.toBe(look);
  });

  it('draws a robot in portions, and then has it at hand', async () => {
    const shelf = new RobotShelf();
    const count = (): number => shelf['shapes'].size;
    const drawn: number[] = [];
    // Each shape seems to take a while.
    let now = 0;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => (now += 40));
    const watch = setInterval(() => drawn.push(count()));
    await shelf.draw(first.id, 'blue');
    clearInterval(watch);
    clock.mockRestore();
    expect(new Set(drawn).size, 'the page had its turn in between').toBeGreaterThan(3);
    const before = count();
    shelf.get(first.id, 'blue');
    expect(count()).toBe(before);
  });

  it('draws no large shape in one go, because the menu answers only between two steps', () => {
    for (const { id } of ROBOTS) {
      const { parts, wheels, gears, fittings } = robotBuilder(id)(getRobot(id), 'blue');
      for (const [name, draw] of Object.entries({ ...parts, ...wheels, ...gears, ...fittings })) {
        const { count } = draw().getAttribute('position');
        // A step is a function of its own, so only the number of steps can be counted.
        const steps = draw.steps ? [...draw.steps()].length + 1 : 1;
        expect(count / steps, `${id}: ${name}`).toBeLessThan(7000);
      }
    }
  });

  it('gives a robot that it has only begun to draw', () => {
    const shelf = new RobotShelf();
    shelf.get(first.id, 'blue');
    const isBegun = (): boolean =>
      shelf['places'].get(`${second.id} blue`)?.missing[0]?.begun !== undefined;
    while (!isBegun()) expect(shelf.work(0, 'blue')).toBe(false);
    const look = shelf.get(second.id, 'blue');
    const alone = new RobotShelf().get(second.id, 'blue');
    for (const [id, shape] of Object.entries(alone.parts)) {
      const { array } = look.parts[id]!.getAttribute('position');
      expect(array, id).toEqual(shape.getAttribute('position').array);
    }
  });

  it('works in small steps: first the shade of the robot on screen, then the other robots', () => {
    const shelf = new RobotShelf();
    shelf.get(second.id, 'blue');
    const look = shelf.get(first.id, 'blue');
    const goal = finished(first.id);
    expect(light(look)).toBeGreaterThan(goal);
    let steps = 0;
    while (light(look) > goal) {
      expect(shelf.work(0, 'blue')).toBe(false);
      steps++;
    }
    expect(steps).toBeGreaterThan(20);
    while (!shelf.work(0, 'blue')) steps++;
    for (const { id } of ROBOTS) {
      expect(light(shelf.get(id, 'blue')), id).toBeCloseTo(finished(id), 3);
    }
  });

  it('prepares the robots of the other team as well, so that a match starts at once', () => {
    const shelf = new RobotShelf();
    shelf.get(first.id, 'blue');
    while (!shelf.work(50, 'blue'));
    const before = performance.now();
    for (const { id } of ROBOTS) shelf.finish(id, 'red');
    // Drawing them would take many times longer.
    expect(performance.now() - before).toBeLessThan(20);
    for (const { id } of ROBOTS) {
      expect(light(shelf.get(id, 'red')), id).toBeCloseTo(light(shelf.get(id, 'blue')), 3);
    }
  });

  it('keeps one shape for everything that looks the same', () => {
    const shelf = new RobotShelf();
    const [blue, red] = [shelf.get('tree-lifter', 'blue'), shelf.get('tree-lifter', 'red')];
    const other = shelf.get('roller-tube', 'blue');
    expect(red.parts.claw).toBe(blue.parts.claw);
    expect(other.parts['lift-lower']).toBe(blue.parts['lift-lower']);
    expect(other.gears.motor).toBe(blue.gears.motor);
    expect(other.wheels['wheel-rear-left']).toBe(blue.wheels['wheel-rear-left']);
    expect(red.parts.frame).not.toBe(blue.parts.frame);
    expect(red.wheels['wheel-rear-left']).not.toBe(blue.wheels['wheel-rear-left']);
  });

  it.each(DRAWN.map((robot) => [robot.id, robot] as const))(
    '%s looks different with a broken chain and with a broken hand',
    (id, robot) => {
      const { fittings, fitting } = robotBuilder(id)(robot, 'blue');
      for (const breaks of [...robot.wheels.map(chainOf), 'hand'] as const) {
        const states = Object.entries(fitting).filter(([, one]) => one.breaks === breaks);
        expect(states.map(([, { isBroken }]) => isBroken)).toEqual([false, true]);
        for (const [, { on }] of states) expect(robot.parts.map((part) => part.id)).toContain(on);
        const [whole, broken] = states.map(([name]) => fittings[name]!());
        for (const shape of [whole!, broken!]) shape.computeBoundingBox();
        expect(broken!.boundingBox!.equals(whole!.boundingBox!)).toBe(false);
      }
    },
  );

  it('gives a robot the same shade as if it had been drawn alone', () => {
    const together = new RobotShelf();
    // Both colours are drawn before the first one has its shade, as in a match of two equal robots.
    for (const { id } of ROBOTS) {
      together.get(id, 'blue');
      together.get(id, 'red');
    }
    while (!together.work(0, 'red'));
    for (const { id } of ROBOTS) {
      const alone = new RobotShelf();
      alone.finish(id, 'red');
      const [one, two] = [together, alone].map((shelf) => shelf.get(id, 'red'));
      for (const group of ['parts', 'wheels', 'gears', 'fittings'] as const) {
        for (const [part, shape] of Object.entries(one![group])) {
          const [a, b] = [shape, two![group][part]!].map((s) => s.getAttribute('surface').array);
          expect(
            a!.every((value, i) => value === b![i]),
            `${id} ${part}`,
          ).toBe(true);
        }
      }
    }
  });

  it('draws nothing twice, on whichever robot and side it is', () => {
    const content = (shape: BufferGeometry): string => {
      const hash = createHash('sha1');
      for (const name of ['position', 'color', 'surface']) {
        hash.update(shape.getAttribute(name).array as Float32Array);
      }
      return hash.digest('hex');
    };
    const drawn = new Map<string, string>();
    const keys = new Map<string, string>();
    for (const robot of ROBOTS) {
      const look = robotBuilder(robot.id)(robot, 'blue');
      const { parts, wheels, gears, fittings } = look;
      const draws = { ...parts, ...wheels, ...gears, ...fittings };
      for (const [id, draw] of Object.entries(draws)) {
        const key = draw.key ?? `${robot.id} ${id}`;
        const shape = content(draw());
        expect(drawn.get(key) ?? shape, `${robot.id} ${id} is what its key says`).toBe(shape);
        expect(
          keys.get(shape) ?? key,
          `${robot.id} ${id} is drawn twice: give both the same key`,
        ).toBe(key);
        drawn.set(key, shape);
        keys.set(shape, key);
      }
    }
  });

  it.each(ROBOTS.map((robot) => [robot.id, robot] as const))(
    'shares only what is really equal: %s',
    (id, robot) => {
      const values = (shape: BufferGeometry, name: string): string =>
        Array.from(shape.getAttribute(name).array).join();
      const [blue, red] = (['blue', 'red'] as const).map((team) => robotBuilder(id)(robot, team));
      for (const group of ['parts', 'wheels', 'gears', 'fittings'] as const) {
        for (const [part, draw] of Object.entries(blue![group])) {
          const [one, two] = [draw(), red![group][part]!()];
          // The shade depends on the shape, so both colours can use the same one.
          expect(values(one, 'surface') === values(two, 'surface'), part).toBe(true);
          const paint = values(one, 'color') === values(two, 'color');
          expect(paint, `${part} has the same colours`).toBe(!draw.painted);
        }
      }
    },
  );

  it('frees every shape at the end', () => {
    const shelf = new RobotShelf();
    const look = shelf.get(first.id, 'blue');
    const shapes = new Set<BufferGeometry>([
      ...Object.values(look.parts),
      ...Object.values(look.wheels),
      ...Object.values(look.gears),
    ]);
    let freed = 0;
    for (const shape of shapes) shape.addEventListener('dispose', () => freed++);
    shelf.dispose();
    expect(freed).toBe(shapes.size);
  });
});
