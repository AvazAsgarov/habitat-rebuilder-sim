import { describe, expect, test } from 'vitest';
import { allowsRewind, getMode } from '../../modes';
import type { SessionStatus } from '../../modes/types';
import { isReached, lacks, proves, SKILLS } from '../../progress';
import { getRobot, ROBOTS } from '../../robots';
import { Referee } from '../../rules';
import { Pilot, standing } from '../../sim/testing';
import { PhysicsWorld } from '../../sim/world';
import { BUMPER, CONTAINER_SPOTS } from '../../spec/field';
import { pieceHeight } from '../../spec/pieces';
import { goalLine } from './goal';
import { DROP_CONE, SET_BLOCK, TAKE_BLOCK } from './move';
import { robotStatus, savedResult, side, trees } from './testing';

const NURSERY = BUMPER.centerZ + 0.8;
const HOME = BUMPER.centerZ - 0.8;

type Robot = SessionStatus['robot'];
const during = (robot: Partial<Robot>, own = side('blue', {})) =>
  ({
    phase: 'running',
    robot: robotStatus({ toolPoint: [0, 0.2, NURSERY], ...robot }),
    scores: { blue: own.score },
    rewinds: 0,
  }) as const;
const CLAW = getRobot('class-bot-plus');
const skill = (id: string) => SKILLS.find((one) => one.id === id)!;

describe('the first piece over the bumper', () => {
  const line = (robot: Partial<Robot>) => goalLine(skill('bumper'), during(robot), CLAW, 'easy');

  test('is taken in the nursery and carried straight across, and a cone is as good as a block', () => {
    expect(line({})).toMatchObject({
      text: 'Drive to a flat block and take it:',
      keys: ['1', 'Space', '3'],
    });
    for (const cones of [0, 1]) {
      expect(line({ carrying: 1, cones }).text).toBe('Drive straight over the yellow bumper.');
    }
    const across = { toolPoint: [0, 0.2, HOME] } as const;
    expect(line({ ...across, carrying: 1 }).text).toBe(
      'Take a piece from the other side of the bumper.',
    );
    expect(line(across)).toMatchObject({
      text: 'Now with a piece. Go back for a block:',
      keys: ['1', 'Space', '3'],
    });
  });
});

describe('the first block', () => {
  const line = (robot: Partial<Robot>, level: 'easy' | 'hard' = 'easy') =>
    goalLine(skill('first-block'), during(robot), CLAW, level);

  test('is asked for as a whole before the start', () => {
    const status = { ...during({}), phase: 'countdown' } as const;
    expect(goalLine(skill('first-block'), status, CLAW, 'easy').text).toBe(
      'Bring one block into a blue container.',
    );
  });

  test('goes from the nursery over the bumper into a container, one move after the other', () => {
    expect(line({})).toMatchObject({
      text: 'Drive to a flat block and take it:',
      keys: ['1', 'Space', '3'],
    });
    expect(line({ carrying: 1 })).toMatchObject({
      text: 'Drive straight over the yellow bumper.',
      keys: [],
    });
    expect(line({ carrying: 1, toolPoint: [0, 0.2, HOME] })).toMatchObject({
      text: 'Drive to a blue container and set it in:',
      keys: ['4', 'Space', '3'],
    });
    // The block stands on the floor of the container, and the hand is still there.
    const [x, , z] = CONTAINER_SPOTS[1]!.position;
    const down = { toolPoint: [x, 0.01, z], gripClosed: false } as const;
    expect(line({ ...down, gripClosed: true })).toMatchObject({ text: 'Let go:', keys: ['Space'] });
    expect(line({ ...down, isHandOpening: true })).toMatchObject({
      text: 'Wait. The hand opens.',
      keys: [],
    });
    expect(line(down)).toMatchObject({ text: 'Lift the hand:', keys: ['3'] });
    expect(line({ toolPoint: [x, 0.2, z] }).text).toBe('Go back for a flat block:');
  });

  test('never praises a cone: a block comes first', () => {
    const cone = { carrying: 1, cones: 1 };
    expect(line(cone)).toEqual({
      text: 'A block comes first. Put the cone back:',
      keys: ['2', 'Space'],
    });
    expect(line({ carrying: 2, cones: 2 })).toEqual(line(cone));
    expect(line(cone, 'hard')).toEqual({
      text: 'A block comes first. Put the cone back.',
      keys: [],
    });
    // Dropped on the own side it would lie loose there.
    expect(line({ ...cone, toolPoint: [0, 0.2, HOME] })).toEqual({
      text: 'A block comes first. Take the cone back.',
      keys: [],
    });
    // With a block below it, it is on its way to a tree.
    expect(line({ carrying: 2, cones: 1 }).text).toBe('Drive straight over the yellow bumper.');
  });

  test('has no keys for ready positions where there are none', () => {
    expect(line({}, 'hard')).toMatchObject({
      text: 'Drive to a flat block and take it.',
      keys: [],
    });
  });
});

test('every other step has its goal in one short line, unless its own page says it', () => {
  for (const { target, id } of SKILLS) {
    const { text } = goalLine(skill(id), during({}), CLAW, 'easy');
    // Drills have a goal of their own, and no match is started for a whole tournament.
    expect(text === '', id).toBe(['stars', 'tournament'].includes(target.kind));
    expect(text.length, id).toBeLessThan(50);
  }
  const three = during({}, side('blue', { 'S-TREE': 2 }));
  expect(goalLine(skill('three-trees'), three, CLAW, 'easy').text).toBe(
    'Build 3 trees. You have 2.',
  );
});

describe('a match without a penalty', () => {
  const clean = (counts = {}) =>
    goalLine(skill('clean-match'), during({}, side('blue', counts)), CLAW, 'easy');

  test('is a tree, and then the rest of the three minutes', () => {
    expect(clean().text).toBe('Build a tree. Get no penalty until 0:00.');
    expect(clean(trees(1)).text).toBe('Now no penalty, nothing loose or held at 0:00.');
    expect(clean(trees(3)).text).toBe(clean(trees(1)).text);
  });

  test('says what still costs points at the end, once the tree stands', () => {
    // Before that, a piece may lie there for a moment.
    expect(clean({ 'P-LOOSE': 1 })).toEqual(clean());
    expect(clean(trees(1, { 'P-LOOSE': 1 })).text).toBe(
      'A piece lies loose on your side. Put it away.',
    );
    expect(clean(trees(1, { 'P-WALL': 2 })).text).toBe('A piece touches the wall. Move it away.');
    expect(clean(trees(2, { 'P-TREE': 1 })).text).toBe('Two trees touch. Move one away.');
  });

  test('is over after a penalty during play', () => {
    for (const counts of [{ 'P-HIT': 1 }, trees(1, { 'P-CROSS': 1, 'P-LOOSE': 1 })]) {
      expect(clean(counts)).toEqual({
        text: 'A penalty. This step needs a new match:',
        keys: ['Esc'],
      });
    }
  });

  test('every line of it can be read at a glance', () => {
    for (const rule of ['P-WALL', 'P-TREE', 'P-LOOSE', 'P-HELD']) {
      expect(clean(trees(1, { [rule]: 1 })).text.length).toBeLessThan(50);
    }
    expect(clean(trees(1)).text.length).toBeLessThan(50);
  });
});

describe('after going back', () => {
  const line = (id: string, rewinds: number, count = 0) =>
    goalLine(skill(id), { ...during({}, side('blue', trees(count))), rewinds }, CLAW, 'easy');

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
  const best = (rewinds: number) =>
    savedResult({
      ...{ rewinds, total: 1120, earned: 1120, trees: 8 },
      opponent: { robotId: 'tree-lifter', skill: 'champion', total: 0 },
    });

  test.each(SKILLS)('the display, the path and the result agree about "$title"', (one) => {
    // A drill and a tournament say their goal themselves, and nobody can go back there.
    const modes = one.modeIds.map(getMode);
    const isSaidThere = modes.every(({ drill, isTournament }) => drill || isTournament);
    expect(line(one.id, 0).text === '').toBe(isSaidThere);
    if (isSaidThere) return expect(modes.some(allowsRewind)).toBe(false);

    for (const rewinds of [0, 1, 5]) {
      const now = Array.from({ length: 9 }, (_, count) => {
        const { score } = side('blue', trees(count));
        return {
          count,
          isDone: isReached(one, { ...score, hasCrossed: count > 0 }, rewinds),
          text: line(one.id, rewinds, count).text,
        };
      });
      const canBeDone = now.some(({ isDone }) => isDone) || proves(best(rewinds), one);
      const isLost = lacks(best(rewinds), one).includes('rewind');
      for (const { count, isDone, text } of now) {
        const name = `${rewinds} rewinds, ${count} trees: ${text}`;
        expect(/^You went back/.test(text), name).toBe(isLost);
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

test.each(ROBOTS)('the keys that put a cone back work with $name', async (robot) => {
  const at = { x: -0.9, z: BUMPER.centerZ + 0.75 };
  const world = await PhysicsWorld.create({
    pieces: [standing('cone', at.x, at.z)],
    robots: [
      {
        team: 'blue',
        robotId: robot.id,
        pose: { x: at.x, z: at.z + 0.6, heading: Math.PI / 2 },
      },
    ],
  });
  const pilot = new Pilot(world);
  pilot.goTo('carry');
  pilot.pick(0);
  const height = () => world.observe().pieces[0]!.position[1];
  expect(height()).toBeGreaterThan(pieceHeight('cone') / 2 + 0.05);
  for (const key of DROP_CONE) {
    if (key === 'grip') pilot.setGrip(false);
    else pilot.goTo(key);
  }
  pilot.wait(1);
  // It stands on the mat again, and the hand is empty.
  expect(height()).toBeCloseTo(pieceHeight('cone') / 2, 3);
  const referee = new Referee({ treeValue: 140 });
  expect(referee.heldPieces(world.observe(), 'blue').size).toBe(0);
  world.dispose();
});
