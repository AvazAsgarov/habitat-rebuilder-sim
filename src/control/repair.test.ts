/** What the match display says about a missing chain has to be so on the field. */
import { afterEach, describe, expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import { headingOf } from '../shared/math';
import type { Breakable } from '../sim/types';
import { PhysicsWorld } from '../sim/world';
import { degrees } from '../spec/units';
import { ArmDriver } from './index';
import { needsRepair } from './repair';
import type { AssistLevel, Pace } from './types';

const worlds: PhysicsWorld[] = [];
afterEach(() => {
  for (const world of worlds.splice(0)) world.dispose();
});

interface Drive {
  readonly robotId: string;
  readonly broken: readonly Breakable[];
  readonly level: AssistLevel;
  readonly pace: Pace;
  readonly key: 'forward' | 'back';
  /** Degrees between the way of the robot and the lines of the field. */
  readonly slant?: number;
}

/** Holds a key for 1.2 seconds. By how many degrees does the robot turn to the left? */
async function turnOf({ robotId, broken, level, pace, key, slant = 0 }: Drive): Promise<number> {
  const heading = degrees(slant);
  const x = key === 'forward' ? -1 : 1;
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [{ team: 'blue', robotId, pose: { x, z: 0.95, heading } }],
    breakdowns: true,
  });
  worlds.push(world);
  const hits = world['robots'][0]!['hits']!;
  hits.load({ ...hits.save(), broken });
  const driver = new ArmDriver(
    ROBOTS.find(({ id }) => id === robotId)!,
    level,
    pace,
  );
  const input = { held: new Set([key]), pressed: new Set<never>() };
  for (let i = 0; i < 1.2 * world.rate; i++) {
    const robot = world.observe().robots[0]!;
    world.step({ blue: driver.update(input, robot, 1 / world.rate) });
  }
  return (headingOf(world.observe().robots[0]!.rotation) - heading) / degrees(1);
}

describe.each(ROBOTS)('$name', ({ id: robotId }) => {
  const chains = [
    { broken: ['left-front-chain'], key: 'back', way: -1 },
    { broken: ['right-rear-chain'], key: 'forward', way: -1 },
  ] as const;

  test.each(chains)('without $broken one hardly feels it up to normal speed', async (chain) => {
    for (const [pace, most] of [
      ['calm', 1],
      ['normal', 10],
    ] as const) {
      const turned = await turnOf({ ...chain, robotId, pace, level: 'medium' });
      expect(Math.abs(turned), pace).toBeLessThan(most);
    }
  });

  test.each(chains)('without $broken it pulls at full speed', async ({ way, ...chain }) => {
    const drive = { ...chain, robotId, pace: 'full' } as const;
    expect(way * (await turnOf({ ...drive, level: 'medium' }))).toBeGreaterThan(4);
    // The help of Easy holds it straight along the field, and only there.
    expect(Math.abs(await turnOf({ ...drive, level: 'easy' }))).toBeLessThan(2);
    expect(way * (await turnOf({ ...drive, level: 'easy', slant: 25 }))).toBeGreaterThan(4);
  });

  test('without both chains of a side it only turns, even at calm speed', async () => {
    const broken = ['left-front-chain', 'left-rear-chain'] as const;
    const drive = { broken, robotId, pace: 'calm', key: 'forward', level: 'medium' } as const;
    expect(await turnOf(drive)).toBeGreaterThan(30);
  });
});

test('a robot needs a repair without its hand, or when a side has no chain left', () => {
  expect(needsRepair([])).toBe(false);
  expect(needsRepair(['left-front-chain'])).toBe(false);
  expect(needsRepair(['left-front-chain', 'right-front-chain'])).toBe(false);
  expect(needsRepair(['left-front-chain', 'right-rear-chain'])).toBe(false);
  expect(needsRepair(['right-front-chain', 'right-rear-chain'])).toBe(true);
  expect(needsRepair(['hand'])).toBe(true);
});
