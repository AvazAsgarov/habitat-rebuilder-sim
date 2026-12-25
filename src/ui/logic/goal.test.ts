import { describe, expect, test } from 'vitest';
import { allowsRewind, getMode } from '../../modes';
import type { SessionStatus } from '../../modes/types';
import { isReached, proves, SKILLS } from '../../progress';
import type { SavedResult } from '../../progress/types';
import { ROBOTS } from '../../robots';
import { Referee } from '../../rules';
import { Pilot, standing } from '../../sim/testing';
import { PhysicsWorld } from '../../sim/world';
import { BUMPER, CONTAINER_SPOTS } from '../../spec/field';
import { goalLine, SET_BLOCK, TAKE_BLOCK } from './goal';
import { side, trees } from './testing';

const NURSERY = BUMPER.centerZ + 0.8;
const HOME = BUMPER.centerZ - 0.8;

type Robot = SessionStatus['robot'];
const during = (robot: Partial<Robot>, own = side('blue', {})) =>
  ({
    phase: 'running',
    robot: { team: 'blue', carrying: 0, toolPoint: [0, 0.2, NURSERY], ...robot } as Robot,
    scores: { blue: own.score },
    rewinds: 0,
  }) as const;
const skill = (id: string) => SKILLS.find((one) => one.id === id)!;

describe('the first block', () => {
  const line = (robot: Partial<Robot>, level: 'easy' | 'hard' = 'easy') =>
    goalLine(skill('first-block'), during(robot), level);

  test('is asked for as a whole before the start', () => {
    const status = { ...during({}), phase: 'countdown' } as const;
    expect(goalLine(skill('first-block'), status, 'easy').text).toBe(
      'Bring one block into a blue container.',
    );
  });

  test('goes from the nursery over the bumper into a container, one move after the other', () => {
    expect(line({})).toEqual({
      text: 'Drive to a flat block and take it:',
      keys: ['1', 'Space', '3'],
    });
    expect(line({ carrying: 1 })).toEqual({
      text: 'Drive straight over the yellow bumper.',
      keys: [],
    });
    expect(line({ carrying: 1, toolPoint: [0, 0.2, HOME] })).toEqual({
      text: 'Drive to a blue container and set it in:',
      keys: ['4', 'Space', '3'],
    });
    // The block stands on the floor of the container, and the hand is still there.
    const [x, , z] = CONTAINER_SPOTS[1]!.position;
    expect(line({ toolPoint: [x, 0.01, z], gripClosed: true })).toEqual({
      text: 'Let go and lift the hand:',
      keys: ['Space', '3'],
    });
    expect(line({ toolPoint: [x, 0.01, z], gripClosed: false })).toEqual({
      text: 'Lift the hand:',
      keys: ['3'],
    });
    expect(line({ toolPoint: [x, 0.2, z] }).text).toMatch(/^Drive to a flat block/);
    // Lost on the way.
    expect(line({ toolPoint: [0, 0.2, HOME] }).text).toMatch(/^Drive to a flat block/);
  });

  test('has no keys for ready positions where there are none', () => {
    expect(line({}, 'hard')).toEqual({ text: 'Drive to a flat block and take it.', keys: [] });
  });
});

test('every other step has its goal in one short line, and a drill says it itself', () => {
  for (const { target, id } of SKILLS) {
    const { text } = goalLine(skill(id), during({}), 'easy');
    expect(text === '', id).toBe(target.kind === 'stars');
    expect(text.length, id).toBeLessThan(50);
  }
  const three = during({}, side('blue', { 'S-TREE': 2 }));
  expect(goalLine(skill('three-trees'), three, 'easy').text).toBe('Build 3 trees. You have 2.');
});

test('after a penalty nobody goes on for a match without one', () => {
  const clean = (own = side('blue', {})) => goalLine(skill('clean-match'), during({}, own), 'easy');
  expect(clean().text).toBe('Build a tree and get no penalty.');
  // A loose piece can still be put away.
  expect(clean(side('blue', { 'P-LOOSE': 1 })).text).toBe('Build a tree and get no penalty.');
  expect(clean(side('blue', { 'P-HIT': 1 }))).toEqual({
    text: 'A penalty. This step needs a new match:',
    keys: ['Esc'],
  });
});

describe('after going back', () => {
  const line = (id: string, rewinds: number, count = 0) =>
    goalLine(skill(id), { ...during({}, side('blue', trees(count))), rewinds }, 'easy');

  test('a step that needs a match without it says so, and what to do', () => {
    for (const id of ['clean-match', 'three-trees']) {
      expect(line(id, 1)).toEqual({
        text: 'You went back. This step needs a new match:',
        keys: ['Esc'],
      });
      expect(line(id, 4, 3)).toEqual(line(id, 1));
    }
  });

  test('the first block and the first tree go on as before', () => {
    for (const id of ['first-block', 'first-tree']) expect(line(id, 2)).toEqual(line(id, 0));
  });

  /** As good as a match can be: every tree, no penalty, and the best bot without a point. */
  const best = (rewinds: number): SavedResult => ({
    ...{ date: '2027-01-02T10:00:00.000Z', modeId: 'solo-match', robotId: 'tree-lifter' },
    ...{ level: 'easy', pace: 'calm', treeValue: 140, seconds: 180, rewinds },
    ...{ total: 1120, earned: 1120, penalties: 0, trees: 8 },
    opponent: { robotId: 'tree-lifter', skill: 'champion', total: 0 },
  });

  test.each(SKILLS)('the display and the path agree about "$title"', (one) => {
    // A drill says its goal itself, and nobody can go back there.
    const isInDrills = one.modeIds.every((id) => getMode(id).drill);
    expect(line(one.id, 0).text === '').toBe(isInDrills);
    if (isInDrills) return expect(one.modeIds.some((id) => allowsRewind(getMode(id)))).toBe(false);

    for (const rewinds of [0, 1, 5]) {
      const now = Array.from({ length: 9 }, (_, count) => {
        const { score } = side('blue', trees(count));
        return {
          count,
          isDone: isReached(one, score, rewinds),
          text: line(one.id, rewinds, count).text,
        };
      });
      const canBeDone = now.some(({ isDone }) => isDone) || proves(best(rewinds), one);
      for (const { count, isDone, text } of now) {
        const name = `${rewinds} rewinds, ${count} trees: ${text}`;
        // Told to begin again exactly when nothing in this match can do it any more.
        expect(/needs a new match/.test(text), name).toBe(!canBeDone);
        // And it never counts up to the goal while nothing happens.
        const [, wanted, have] = /Build (\d) trees. You have (\d)/.exec(text) ?? [];
        if (wanted) expect(Number(have) >= Number(wanted), name).toBe(isDone);
      }
    }
  });
});

test.each(ROBOTS)('the keys for one block work with $name', async (robot) => {
  const [x, , z] = CONTAINER_SPOTS[1]!.position;
  const world = await PhysicsWorld.create({
    pieces: [standing('block', x, z + 0.49)],
    robots: [
      { team: 'blue', robotId: robot.id, pose: { x, z: z + 0.94 + 0.3, heading: Math.PI / 2 } },
    ],
  });
  const pilot = new Pilot(world);
  pilot.goTo('carry');
  pilot.follow({ over: 'block', press: TAKE_BLOCK, text: '' }, [x, z + 0.49]);
  expect(world.observe().pieces[0]!.position[1]).toBeGreaterThan(0.05);
  // Nobody hits the middle exactly. This close to the wall, a block hangs in the tube until it goes up.
  pilot.follow({ over: 'container', press: SET_BLOCK, text: '' }, [x, z - 0.008]);
  pilot.wait(1);
  const referee = new Referee({ treeValue: 140 });
  expect(referee.score(world.observe(), 'blue')).toMatchObject({ earned: 10, total: 10 });
  world.dispose();
});
