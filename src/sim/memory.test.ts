/**
 * The engine has its own memory, and nothing there is thrown away by itself. A student who plays
 * all evening starts match after match in the same page.
 */
import { expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import { createRandom } from '../shared/random';
import { START_POSES } from '../spec/field';
import { loadJolt } from './jolt/engine';
import { fillNursery } from './nursery';
import { IDLE, type WorldSetup } from './types';
import { PhysicsWorld } from './world';

/** The engine keeps a few things from the first match on. */
const FIRST = 2;
const MATCHES = 12;
/** Bytes. The gaps between the blocks differ a little. Ten forgotten things of the smallest kind are more. */
const GAPS = 60;

/** What the JavaScript side of the engine keeps for the addresses that it knows. */
function wrappers(jolt: object): number {
  const { getCache } = jolt as { getCache(of: unknown): object | undefined };
  const classes = Object.values(jolt).filter((one) => typeof one === 'function');
  return classes.reduce((sum, one) => sum + Object.keys(getCache(one) ?? {}).length, 0);
}

test.each(ROBOTS)('match after match with $name leaves nothing behind', async ({ id }) => {
  const jolt = await loadJolt();
  const { sGetTotalMemory, sGetFreeMemory } = jolt.JoltInterface.prototype;
  const used = (): number => sGetTotalMemory() - sGetFreeMemory();
  const setup: WorldSetup = {
    pieces: fillNursery(createRandom(3)),
    robots: (['blue', 'red'] as const).map((team) => ({
      team,
      robotId: id,
      pose: START_POSES[team],
    })),
    breakdowns: true,
  };
  const left: number[] = [];
  for (let match = 0; match < MATCHES; match++) {
    const world = await PhysicsWorld.create(setup);
    const saved = [world.save()];
    for (let step = 0; step < 60; step++) {
      world.step({ blue: { ...IDLE, forward: 1, grip: true }, red: { ...IDLE, turn: 1 } });
      if (step % 20 === 0) saved.push(world.save());
    }
    // As somebody who goes back: the moments after it are released, the others stay until the end.
    world.restore(saved[1]!);
    saved.pop()!.release();
    world.rescue('blue');
    for (let step = 0; step < 30; step++) world.step({});
    expect(used()).toBeGreaterThan(5e6);
    expect(wrappers(jolt)).toBeGreaterThan(100);
    world.dispose();
    left.push(used());
    expect(wrappers(jolt)).toBe(0);
  }
  expect(left.at(-1)! - left[FIRST]!).toBeLessThan(GAPS);
});
