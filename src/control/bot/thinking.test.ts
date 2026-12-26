/** Every step of the bot is part of a picture on the screen, so none may take long. */
import { afterEach, expect, test, vi } from 'vitest';
import { getRobot, ROBOTS } from '../../robots';
import { fillNursery } from '../../sim';
import { PhysicsWorld } from '../../sim/world';
import { createRandom } from '../../shared/random';
import { START_POSES } from '../../spec/field';
import { shapeOf } from '../autopilot/shape';
import { createBot } from './index';

afterEach(() => vi.restoreAllMocks());

test.each(ROBOTS)('$name works out the size of its hand only once', ({ id }) => {
  const shape = shapeOf(getRobot(id));
  expect(shape.hand('pickup-block')).toBe(shape.hand('pickup-block'));
  expect(shape.hand('pickup-block')).not.toBe(shape.hand('pickup-cone'));
});

test('divides its thinking into portions of about the same size', async () => {
  const world = await PhysicsWorld.create({
    pieces: fillNursery(createRandom(1)),
    robots: [
      { team: 'red', robotId: 'roller-tube', pose: START_POSES.red },
      { team: 'blue', robotId: 'roller-tube', pose: { x: 1.1, z: 1, heading: 0 } },
    ],
  });
  const bot = createBot({ team: 'red', robotId: 'roller-tube', skill: 'champion', seed: 1 });
  // Directions are most of what it works out, so their number says how much it thinks.
  const directions = vi.spyOn(Math, 'atan2');
  let most = 0;
  for (let i = 0; i < 20 * world.rate; i++) {
    const state = world.observe();
    directions.mockClear();
    const { command } = bot.update(state, 1 / world.rate);
    most = Math.max(most, directions.mock.calls.length);
    world.step({ red: command });
  }

  expect(most).toBeLessThan(4000);
  world.dispose();
}, 60_000);
