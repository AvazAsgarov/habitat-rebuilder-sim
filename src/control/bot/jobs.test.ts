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
import { openJobs, stackOf } from './jobs';
import { SKILL_LEVELS } from './skills';
import type { Stack } from './stacks';

const PLACES = treePlaces('red');

async function jobsWith(
  robotId: string,
  pieces: readonly PieceStart[],
  load: Stack = [],
  aim = DEFAULTS.aim,
  seconds = 0,
) {
  const pose = START_POSES.red;
  const world = await PhysicsWorld.create({ pieces, robots: [{ team: 'red', robotId, pose }] });
  const player = new Player(getRobot(robotId), 'red', { ...DEFAULTS, aim });
  for (let i = 0; i < seconds * world.rate; i++) world.step({});
  player.see(world.observe());
  world.dispose();
  return openJobs(player, load).map((job) => ({ ...job, stack: stackOf(job).join(' ') }));
}

const tree = (place: (typeof PLACES)[number], levels: number): PieceStart[] =>
  [
    standing('block', place.x, place.z, CONTAINER.floor),
    standing('block', place.x, place.z, CONTAINER.floor + BLOCK.height),
    standing('cone', place.x, place.z, CONTAINER.floor + 2 * BLOCK.height),
  ].slice(0, levels);

test('an empty side has room for eight trees', async () => {
  const single = await jobsWith('class-bot-plus', []);
  expect(single.map(({ stack }) => stack)).toEqual(Array(8).fill('block'));
  const whole = await jobsWith('tree-lifter', [], ['block', 'cone']);
  expect(whole.map(({ stack }) => stack)).toEqual(Array(8).fill('block block cone'));
});

test('it goes on with what stands there, and leaves finished trees alone', async () => {
  const built = [...tree(PLACES[0]!, 3), ...tree(PLACES[2]!, 1), ...tree(PLACES[4]!, 2)];
  const at = async (robotId: string, place: number) =>
    (await jobsWith(robotId, built)).filter((job) => job.place === place).map(({ stack }) => stack);
  expect(await at('class-bot-plus', 0)).toEqual([]);
  expect(await at('class-bot-plus', 2)).toEqual(['block']);
  expect(await at('class-bot-plus', 4)).toEqual(['cone']);
  expect(await at('roller-tube', 2)).toEqual(['block', 'block cone']);
  // Tree Lifter cannot raise a cone above two blocks.
  expect(await at('tree-lifter', 4)).toEqual([]);
});

test('nothing is built where a piece has fallen over', async () => {
  const { x, z } = PLACES[0]!;
  const jobs = await jobsWith('class-bot-plus', [lying('cone', x, z, 0.06)]);
  expect(new Set(jobs.map(({ place }) => place))).toEqual(new Set([2, 3, 4, 5, 6, 7]));
});

test('who aims badly does not build beside a tree, where the hand would knock it over', async () => {
  const built = [...tree(PLACES[0]!, 3), ...tree(PLACES[2]!, 1)];
  const places = async (skill: keyof typeof SKILL_LEVELS) =>
    (await jobsWith('class-bot-plus', built, [], SKILL_LEVELS[skill].aim)).map(
      ({ place }) => place,
    );
  expect(await places('rookie')).toEqual([2, 4, 5, 6, 7]);
  expect(await places('regular')).toEqual([1, 2, 3, 4, 5, 6, 7]);
});

test('a piece that lies on the frame counts as carried', async () => {
  const { x, z } = START_POSES.red;
  const onFrame = standing('block', x, z + 0.1, 0.16);
  const most = async (pieces: readonly PieceStart[]) =>
    Math.max(...(await jobsWith('tree-lifter', pieces, [], 0, 1)).map(({ to }) => to));
  expect(await most([])).toBe(3);
  expect(await most([onFrame])).toBe(2);
});

test('a load only fits where its lowest piece is the next one', async () => {
  const built = [...tree(PLACES[2]!, 1), ...tree(PLACES[4]!, 2)];
  const at = async (load: Stack) =>
    (await jobsWith('roller-tube', built, load))
      .filter(({ stack }) => stack === load.join(' '))
      .map(({ place }) => place);
  expect(await at(['cone'])).toEqual([4]);
  expect(await at(['block', 'cone'])).toEqual([2]);
  expect(await jobsWith('roller-tube', built, ['cone', 'cone'])).toEqual([]);
});
