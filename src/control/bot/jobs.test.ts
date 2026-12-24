import { expect, test } from 'vitest';
import { getRobot } from '../../robots';
import { PhysicsWorld } from '../../sim/world';
import { lying, standing } from '../../sim/testing';
import type { PieceStart } from '../../sim/types';
import { CONTAINER, START_POSES } from '../../spec/field';
import { BLOCK } from '../../spec/pieces';
import { DEFAULTS } from '../autopilot/options';
import { treePlaces } from '../autopilot/places';
import { Player } from '../autopilot/player';
import { tripsOf } from '../autopilot/trips';
import { fits, openJobs } from './jobs';

const PLACES = treePlaces('red');

async function jobsWith(robotId: string, pieces: readonly PieceStart[]) {
  const pose = START_POSES.red;
  const world = await PhysicsWorld.create({ pieces, robots: [{ team: 'red', robotId, pose }] });
  const player = new Player(getRobot(robotId), 'red', DEFAULTS);
  player.see(world.observe());
  world.dispose();
  return openJobs(player, tripsOf(getRobot(robotId)));
}

const tree = (place: (typeof PLACES)[number], levels: number): PieceStart[] =>
  [
    standing('block', place.x, place.z, CONTAINER.floor),
    standing('block', place.x, place.z, CONTAINER.floor + BLOCK.height),
    standing('cone', place.x, place.z, CONTAINER.floor + 2 * BLOCK.height),
  ].slice(0, levels);

test('an empty side has room for eight trees', async () => {
  expect(await jobsWith('class-bot-plus', [])).toHaveLength(8);
  expect(await jobsWith('tree-lifter', [])).toHaveLength(8);
});

test('the tree that needs the least comes first, a finished one not at all', async () => {
  const pieces = [...tree(PLACES[0]!, 3), ...tree(PLACES[2]!, 1), ...tree(PLACES[4]!, 2)];
  const jobs = await jobsWith('class-bot-plus', pieces);
  expect(jobs).toHaveLength(7);
  expect(jobs[0]!.trip.takes[0]!.kind).toBe('cone');
  expect(jobs[0]!.spot[0]).toBeCloseTo(PLACES[4]!.x);
  expect(jobs[1]!.trip.place.press[0]).toBe('place-2');
  expect(jobs[1]!.spot[0]).toBeCloseTo(PLACES[2]!.x);
});

test('nothing is built where a piece has fallen over', async () => {
  const { x, z } = PLACES[0]!;
  const jobs = await jobsWith('tree-lifter', [lying('cone', x, z, 0.06)]);
  expect(jobs).toHaveLength(6);
});

test('a load fits when the trip takes the same pieces first', () => {
  const [whole] = tripsOf(getRobot('tree-lifter'));
  const load = (...kinds: ('block' | 'cone')[]) => kinds.map((kind) => ({ kind }) as never);
  expect(fits(load(), whole!)).toBe(true);
  expect(fits(load('block', 'cone'), whole!)).toBe(true);
  expect(fits(load('block', 'cone', 'block'), whole!)).toBe(true);
  expect(fits(load('block'), whole!)).toBe(false);
  expect(fits(load('cone', 'cone'), whole!)).toBe(false);
});
