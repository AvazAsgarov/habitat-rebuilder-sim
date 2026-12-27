import { beforeAll, expect, test } from 'vitest';
import { getRobot } from '../../robots';
import type { RobotState, WorldState } from '../../sim/types';
import { PhysicsWorld } from '../../sim/world';
import { START_POSES } from '../../spec/field';
import { MATCH_SECONDS } from '../../spec/rules';
import { DEFAULTS } from '../autopilot/options';
import { Player } from '../autopilot/player';
import { Escape } from './escape';
import type { Guard } from './guard';
import { createBot } from './index';
import { StandstillWatch } from './standstill';

const ID = 'class-bot-plus';
let still: WorldState;

beforeAll(async () => {
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [{ team: 'red', robotId: ID, pose: START_POSES.red }],
  });
  still = world.observe();
  world.dispose();
});

/** The same moment at another time, with something else about the robot. */
const at = (time: number, change: Partial<RobotState> = {}): WorldState => ({
  ...still,
  time,
  robots: [{ ...still.robots[0]!, ...change }],
});

/** A robot that nothing moves, and the reason that the display hears. */
function standing() {
  const player = new Player(getRobot(ID), 'red', DEFAULTS);
  // It never drives here, so nobody has to guard the way.
  const escape = new Escape(player, null as unknown as Guard, () => ({}));
  let hasFinished = false;
  const watch = new StandstillWatch(player, escape, () => hasFinished);
  return {
    finish: () => (hasFinished = true),
    /** What it says now. `works` tells how the last move ended, if one has. */
    see(state: WorldState, works?: boolean) {
      player.see(state);
      if (works !== undefined) escape.note(works);
      return watch.see();
    },
    rescue(state: WorldState) {
      player.see(state);
      for (const keys = escape.callForHelp(0); !keys.next().done;) player.see(state);
    },
  };
}

test('says that it waits for a rescue once it has been stuck for five seconds', () => {
  const { see } = standing();
  expect(see(at(20), false)).toBeNull();
  expect(see(at(24.9), false)).toBeNull();
  expect(see(at(25), false)).toBe('waits for rescue');
});

test('says nothing while it stands still on purpose', () => {
  const { see } = standing();
  see(at(20), true);
  expect(see(at(40))).toBeNull();
});

test.each([
  ['the robot', { position: [0, 0, 0] }],
  ['the hand', { toolPoint: [0, 0, 0] }],
  ['its team', { rescueIn: 4 }],
] as const)('says nothing any more when %s moves', (_, change) => {
  const { see } = standing();
  see(at(20), false);
  expect(see(at(30), false)).toBe('waits for rescue');
  expect(see(at(30.1, change))).toBeNull();
});

test('promises no rescue that does not come', () => {
  const late = standing();
  late.see(at(MATCH_SECONDS - 35), false);
  expect(late.see(at(MATCH_SECONDS - 29), false)).toBe('stuck');

  const again = standing();
  again.see(at(20), false);
  again.rescue(at(30));
  again.see(at(35), false);
  expect(again.see(at(41), false)).toBe('stuck');
});

test('says that it has finished when nothing is left to do', () => {
  const { see, finish } = standing();
  finish();
  expect(see(at(100), true)).toBeNull();
  expect(see(at(105), true)).toBe('finished');

  // The whole bot does so too, on a field without a single piece.
  const bot = createBot({ team: 'red', robotId: ID, skill: 'champion', seed: 1 });
  const heard = Array.from({ length: 8 * 120 }, (_, i) => bot.update(at(100 + i / 120), 1 / 120));
  expect(heard[4 * 120]!.standstill).toBeNull();
  expect(heard.at(-1)!.standstill).toBe('finished');
});
