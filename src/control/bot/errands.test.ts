/** What the bot makes of pieces that are hard to take. */
import { expect, test } from 'vitest';
import { getRobot, ROBOTS } from '../../robots';
import type { Vec2 } from '../../shared/math';
import { standing } from '../../sim/testing';
import { PhysicsWorld } from '../../sim/world';
import { FIELD_SIZE, START_POSES } from '../../spec/field';
import { BLOCK } from '../../spec/pieces';
import { degrees } from '../../spec/units';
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

/** Between a block and the wall. Every hand fits in from some directions, but not from all. */
const ROOM = 0.06;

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
  const first = toTake(player, misses).find(({ pick }) => pick!.piece.id === 0)!;
  misses.note(first);
  expect(wanted()).toEqual([0, 1]);
  const extra = (id: number) =>
    toTake(player, misses).find(({ pick }) => pick!.piece.id === id)!.extra;
  expect(extra(0)).toBeGreaterThan(extra(1));
  misses.note(first);
  expect(wanted()).toEqual([1]);
});

test('thinks about each piece once, however many trees need it', async () => {
  const player = await seeing('tree-lifter', [
    [0.4, 0.6],
    [0.4, 1.2],
  ]);
  const later: Option = { ...TAKE, seconds: 20 };
  const errands = errandsFor(player, {
    options: [later, TAKE, later, TAKE],
    load: [],
    misses: new Misses(),
    nextComes: 0,
  });
  expect(errands.map(({ pick }) => pick!.piece.id).sort()).toEqual([0, 1]);
  expect(errands.map(({ option }) => option)).toEqual([TAKE, TAKE]);
});

test('thinks about far pieces only when no way leads to a near one', async () => {
  const rows = [0.4, 0.7, 1, 1.3];
  const blocks = [0.5, 0.2, -0.1].flatMap((x) => rows.map((z): Vec2 => [x, z]));
  const player = await seeing('class-bot-plus', blocks);
  const count = (isLost: boolean): number =>
    errandsFor(player, { options: [TAKE], load: [], misses: new Misses(), nextComes: 0, isLost })
      .length;
  expect(count(false)).toBeLessThan(blocks.length);
  expect(count(true)).toBe(blocks.length);
});

test('never opens a full hand over its own side when that makes one loose piece too many', async () => {
  const inNursery: Vec2 = [0.4, 1.2];
  const loose: Vec2[] = [0.5, 0.9, 1.3].map((z) => [1.1, z]);
  const wantsLoose = async (count: number, hasLoad: boolean): Promise<boolean> => {
    const player = await seeing('tree-lifter', [inNursery, ...loose.slice(0, count)]);
    const errands = errandsFor(player, {
      options: [TAKE],
      load: hasLoad ? [{ ...player.state.pieces[0]!, id: 9 }] : [],
      misses: new Misses(),
      nextComes: 0,
    });
    const best = errands.reduce((a, b) => (b.extra < a.extra ? b : a));
    return best.pick!.piece.id > 0;
  };
  expect(await wantsLoose(3, false)).toBe(true);
  expect(await wantsLoose(2, true)).toBe(true);
  expect(await wantsLoose(3, true)).toBe(false);
});

test.each(ROBOTS)(
  '$name comes to a piece at the wall so that its hand has room',
  async ({ id }) => {
    const atWall = FIELD_SIZE / 2 - BLOCK.radius - ROOM;
    const player = await seeing(id, [[atWall, 0.9]]);
    const [{ spot, reach, pick }, ...others] = toTake(player, new Misses()) as [
      Errand,
      ...Errand[],
    ];
    expect(others).toEqual([]);
    const { hand, piece } = pick!;
    const lostFrom = (heading: number): number => {
      const [x, z] = pointAhead({ x: spot[0], z: spot[1], heading }, -reach);
      return new Survey(player).reaching({ x, z, heading }, hand, piece);
    };
    const thoughts = wayToGoal(player, [{ spot, reach, pick, extra: 0, work: 1 }]);
    let step = thoughts.next();
    while (!step.done) step = thoughts.next();
    const { x, z } = player.stand;
    const [fromX, fromZ] = step.value!.legs.at(-1)?.to ?? [x, z];
    expect(lostFrom(Math.atan2(fromZ - spot[1], spot[0] - fromX))).toBe(0);
    expect(Math.max(...[0, 30, 60, 90].map((angle) => lostFrom(degrees(angle))))).toBeGreaterThan(
      0,
    );
  },
);
