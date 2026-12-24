import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { RobotShelf, type DrawnRobot } from './shelf';
import { ROBOTS } from '../../robots/index';

const [first, second] = ROBOTS as [(typeof ROBOTS)[number], (typeof ROBOTS)[number]];

/** Sum of the light that arrives at all corners: less when the soft shade is there. */
const light = ({ parts, wheels }: DrawnRobot): number => {
  let sum = 0;
  for (const shape of [...Object.values(parts), ...Object.values(wheels)]) {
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
    expect(shelf.get(first.id, 'blue')).toBe(look);
    expect(shelf.get(first.id, 'red')).not.toBe(look);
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

  it('frees every shape at the end', () => {
    const shelf = new RobotShelf();
    const look = shelf.get(first.id, 'blue');
    const shapes = new Set<BufferGeometry>([
      ...Object.values(look.parts),
      ...Object.values(look.wheels),
    ]);
    let freed = 0;
    for (const shape of shapes) shape.addEventListener('dispose', () => freed++);
    shelf.dispose();
    expect(freed).toBe(shapes.size);
  });
});
