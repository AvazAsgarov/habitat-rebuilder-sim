import { expect, test } from 'vitest';
import { ROBOTS } from '../../../src/robots';
import { Play, RATE } from './play';

test('a film of a match has a driver in both robots', async () => {
  const robot = ROBOTS[0]!.id;
  const play = await Play.start({ robot, seed: 1, foe: { robot, skill: 'champion' } });
  try {
    const placesNow = () => play.look().robots.map(({ position }) => position);
    const before = placesNow();
    // Three seconds of countdown, and then enough time to think and to leave the Starting Plot.
    for (let i = 0; i < 9 * RATE; i++) play.step();
    placesNow().forEach(([x, , z], i) => {
      const [fromX, , fromZ] = before[i]!;
      expect(Math.hypot(x - fromX, z - fromZ), `robot ${i}`).toBeGreaterThan(0.2);
    });
  } finally {
    play.stop();
  }
});
