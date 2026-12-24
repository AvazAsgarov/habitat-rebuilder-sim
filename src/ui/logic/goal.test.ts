import { describe, expect, test } from 'vitest';
import type { SessionStatus } from '../../modes/types';
import { SKILLS } from '../../progress';
import { ROBOTS } from '../../robots';
import { Referee } from '../../rules';
import { Pilot, standing } from '../../sim/testing';
import { PhysicsWorld } from '../../sim/world';
import { BUMPER, CONTAINER_SPOTS } from '../../spec/field';
import { goalLine, SET_BLOCK, TAKE_BLOCK } from './goal';
import { side } from './testing';

const NURSERY = BUMPER.centerZ + 0.8;
const HOME = BUMPER.centerZ - 0.8;

type Robot = SessionStatus['robot'];
const during = (robot: Partial<Robot>, own = side('blue', {})) =>
  ({
    phase: 'running',
    robot: { team: 'blue', carrying: 0, toolPoint: [0, 0.2, NURSERY], ...robot } as Robot,
    scores: { blue: own.score },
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
