import { expect, test } from 'vitest';
import { ROBOTS } from '../../robots';
import { looseOn } from '../../rules/places';
import { StateView } from '../../rules/state-view';
import type { Vec2 } from '../../shared/math';
import type { PieceStart } from '../../sim/types';
import { PhysicsWorld } from '../../sim/world';
import { START_POSES } from '../../spec/field';
import { CONE } from '../../spec/pieces';
import { createBot } from './index';

const lying = ([x, z]: Vec2): PieceStart => ({
  kind: 'cone',
  position: [x, CONE.radius, z],
  rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2],
});

/** Lets a bot play with nothing but fallen cones, and tells how many still lie on its side. */
async function tidyUp(robotId: string, cones: readonly Vec2[], seconds: number) {
  const world = await PhysicsWorld.create({
    pieces: cones.map(lying),
    robots: [{ team: 'red', robotId, pose: START_POSES.red }],
  });
  const bot = createBot({ team: 'red', robotId, skill: 'champion', seed: 1 });
  let state = world.observe();
  const loose = () => looseOn(new StateView(state), 'red', []).length;
  const before = loose();
  for (let i = 0; i < seconds * world.rate && loose() > 0; i++) {
    world.step({ red: bot.update(state, 1 / world.rate).command });
    state = world.observe();
  }
  const after = loose();
  world.dispose();
  return { before, after };
}

test.each(ROBOTS.map(({ id }) => id))(
  '%s pushes fallen cones back into the nursery',
  { timeout: 120_000 },
  async (robotId) => {
    const cones: Vec2[] = [
      [1.2, 0.85],
      [0.9, 1.35],
    ];
    expect(await tidyUp(robotId, cones, 30)).toEqual({ before: 2, after: 0 });
  },
);

test('a cone at the wall, where no robot fits behind it, does not keep it from the others', async () => {
  const cones: Vec2[] = [
    [1.7, 0.85],
    [0.9, 1.35],
  ];
  expect(await tidyUp('class-bot-plus', cones, 30)).toEqual({ before: 2, after: 1 });
}, 120_000);
