import { expect, test } from 'vitest';
import { add, length, scale, sub, type Vec3 } from '../../shared/math';
import { createRandom } from '../../shared/random';
import { blocks, distanceTo, type Solid } from './solids';
import { LYING, piece, sceneOf } from './testing';

const { solids } = sceneOf(
  [
    piece('block', [0.5, 0.02, 0]),
    piece('cone', [0.5, 0.06, 0.4]),
    piece('cone', [0, 1, 0], LYING),
  ],
  [
    { x: 0, z: 0, heading: 0.4 },
    { x: 1, z: 1, heading: 2 },
  ],
);
const robot = solids.robots[0]!;
const all: readonly Solid[] = [...solids.pieces, ...robot.drivetrain, ...robot.mechanism];

test('a line of sight ends at a thing exactly when it comes into it', () => {
  const random = createRandom(7);
  const anywhere = (): Vec3 => [random() - 0.5, random() - 0.5, random() - 0.5];
  let [through, past] = [0, 0];
  for (const solid of all) {
    for (let i = 0; i < 40; i++) {
      const from = add(solid.middle, scale(anywhere(), 5 * solid.reach));
      const to = add(solid.middle, scale(anywhere(), 2 * solid.reach));
      const far = 1.6 * length(sub(to, from));
      const way = scale(sub(to, from), 1.6 / far);
      const steps = 400;
      const gap = Math.min(
        ...Array.from({ length: steps + 1 }, (_, k) =>
          distanceTo(solid, add(from, scale(way, (far * k) / steps))),
        ),
      );
      // A line that only just touches a thing may go either way.
      if (Math.abs(gap) < 0.002) continue;
      expect(blocks(solid, from, way, far)).toBe(gap < 0);
      if (gap < 0) through++;
      else past++;
    }
  }
  expect(Math.min(through, past)).toBeGreaterThan(200);
});
