/** What the bot makes of pieces that are hard to take. */
import { expect, test } from 'vitest';
import { getRobot, ROBOTS } from '../../robots';
import type { Vec2 } from '../../shared/math';
import { standing } from '../../sim/testing';
import { PhysicsWorld } from '../../sim/world';
import { FIELD_SIZE, START_POSES } from '../../spec/field';
import { BLOCK } from '../../spec/pieces';
import { DEFAULTS } from '../autopilot/options';
import { Player } from '../autopilot/player';
import { errandsFor, Misses, type Errand } from './errands';
import type { Option } from './plan';
import { Survey } from './survey';
import { pointAhead } from './steps';
import { wayToGoal } from './ways';

const TAKE: Option = { do: 'take', kind: 'block', points: 10, seconds: 10 };

async function seeing(robotId: string, blocks: readonly Vec2[]): Promise<Player> {
  const world = await PhysicsWorld.create({
    pieces: blocks.map(([x, z]) => standing('block', x, z)),
    robots: [{ team: 'red', robotId, pose: START_POSES.red }],
  });
  const player = new Player(getRobot(robotId), 'red', DEFAULTS);
  player.see(world.observe());
  world.dispose();
  return player;
}

/** Between a block and the wall. The hand fits in from the side, but not from the front. */
const ROOM = 0.05;

const toTake = (player: Player, misses: Misses): Errand[] =>
  errandsFor(player, { options: [TAKE], load: [], misses, nextComes: 0 });

test('wants another piece when it has missed one twice', async () => {
  const player = await seeing('class-bot-plus', [
    [0.4, 0.6],
    [0.4, 1.2],
  ]);
  const misses = new Misses();
  const wanted = () =>
    toTake(player, misses)
      .map(({ pick }) => pick!.piece.id)
      .sort();
  expect(wanted()).toEqual([0, 1]);
  misses.note('pieces', 0);
  expect(wanted()).toEqual([0, 1]);
  const extra = (id: number) =>
    toTake(player, misses).find(({ pick }) => pick!.piece.id === id)!.extra;
  expect(extra(0)).toBeGreaterThan(extra(1));
  misses.note('pieces', 0);
  expect(wanted()).toEqual([1]);
});

test.each(ROBOTS)('$name comes to a piece at the wall from a side with room', async ({ id }) => {
  const atWall = FIELD_SIZE / 2 - BLOCK.radius - ROOM;
  const player = await seeing(id, [[atWall, 0.9]]);
  const [errand] = toTake(player, new Misses());
  const thoughts = wayToGoal(player, [errand!]);
  let step = thoughts.next();
  while (!step.done) step = thoughts.next();
  const { x, z } = player.stand;
  const [fromX, fromZ] = step.value!.legs.at(-1)?.to ?? [x, z];
  const [toX, toZ] = errand!.spot;
  const heading = Math.atan2(fromZ - toZ, toX - fromX);
  const [endX, endZ] = pointAhead({ x: toX, z: toZ, heading }, -errand!.reach);
  const { hand, piece } = errand!.pick!;
  const lost = new Survey(player).reaching({ x: endX, z: endZ, heading }, hand, piece);
  expect(lost).toBe(0);
});
