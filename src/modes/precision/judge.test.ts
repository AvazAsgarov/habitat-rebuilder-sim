import { describe, expect, test } from 'vitest';
import { scene, type Scene } from '../../rules/testing/scene';
import { getRobot } from '../../robots';
import { toolPointIn } from '../../robots/placing';
import { CONTAINER, CONTAINER_SPOTS, FIELD_SIZE, insideHalf } from '../../spec/field';
import { BLOCK, CONE } from '../../spec/pieces';
import { inches } from '../../spec/units';
import type { Mark } from '../drill';
import type { SessionOptions } from '../types';
import { PrecisionJudge } from './judge';
import { layoutOf } from './layout';

/** With an even seed the right end of blue's second container is free. */
const OPTIONS: SessionOptions = {
  modeId: 'precision',
  robotId: 'class-bot-plus',
  level: 'easy',
  treeValue: 140,
  team: 'blue',
  seed: 2,
};
const INDEX = 1;
const [X, , Z] = CONTAINER_SPOTS[INDEX]!.position;
const { best, tree } = layoutOf(OPTIONS);
const BEST = best[0] - X;
/** Millimetres to the right wall for a block this far beside the best spot. */
const toWall = (aside: number): number =>
  1000 * (insideHalf(CONTAINER.floor).x - BEST - aside - BLOCK.radius);

/** The tree from the start is 0 to 2, the loose blocks are 3 and 4, the loose cone is 5. */
const start = (): Scene =>
  scene()
    .robot('blue', 26, 44)
    .tree([0, 1, 2], 'blue', INDEX, tree[0] - X)
    .block(3)
    .onMat(12, 33)
    .block(4)
    .onMat(12, 45)
    .cone(5)
    .onMat(42, 41);

const withBlock = (aside = 0): Scene =>
  start()
    .block(3)
    .inContainer('blue', INDEX, BEST + aside);
const finished = (aside = 0): Scene => withBlock(aside).block(4).on(3).cone(5).on(4);

/** Shows the judge one scene after the other, each for some seconds. */
function judged(...scenes: readonly (readonly [Scene, seconds: number])[]): PrecisionJudge {
  const judge = new PrecisionJudge(OPTIONS, 20);
  let tick = 0;
  for (const [shown, seconds] of [[start(), 0.1] as const, ...scenes]) {
    for (let i = 0; i < Math.round(seconds * 120); i++) {
      judge.update(shown.state(++tick / 120));
      if (judge.outcome) return judge;
    }
  }
  return judge;
}

const rulers = (marks: readonly Mark[]) =>
  marks.flatMap((mark) => (mark.kind === 'room' ? mark : []));

describe('a good tree', () => {
  test('before anything happens there is a task, a goal, and no value', () => {
    const { status, outcome } = judged([start(), 5]);
    expect(outcome).toBeNull();
    expect(status).toMatchObject({ done: 0, of: 3, value: null });
    expect(status.marks).toEqual([
      {
        kind: 'goal',
        area: {
          minX: expect.closeTo(X + BEST - BLOCK.radius, 6),
          maxX: expect.closeTo(X + BEST + BLOCK.radius, 6),
          minZ: expect.closeTo(Z - BLOCK.radius, 6),
          maxZ: expect.closeTo(Z + BLOCK.radius, 6),
        },
      },
    ]);
  });

  test('is worth its smallest room, and the drill says where that is', () => {
    const { status, outcome } = judged([withBlock(0.004), 1], [finished(0.004), 1]);
    expect(outcome?.value).toBeCloseTo(toWall(0.004), 1);
    expect(outcome?.because).toMatch(/right wall/);
    expect(status).toMatchObject({ done: 3, value: outcome?.value });
  });

  test('the best spot has the same room on all four sides', () => {
    expect(judged([finished(), 1]).outcome?.value).toBeCloseTo(toWall(0), 1);
    const { z } = insideHalf(CONTAINER.floor);
    expect(toWall(0)).toBeCloseTo(1000 * (z - BLOCK.radius), 3);
    expect(judged([finished(-0.001), 1]).outcome?.because).toMatch(/other tree/);
    expect(judged([finished(0.001), 1]).outcome?.because).toMatch(/right wall/);
    expect(judged([finished().move(3, [0, 0, 0.001]), 1]).outcome?.because).toMatch(/front wall/);
    expect(judged([finished().move(3, [0, 0, -0.001]), 1]).outcome?.because).toMatch(/back wall/);
  });

  test('every rest counts: a better place later does not make up for a worse one', () => {
    const { outcome } = judged([withBlock(0.012), 1], [finished(), 1]);
    expect(outcome?.value).toBeCloseTo(toWall(0.012), 1);
  });

  test('nothing counts while the hand still holds it, and a rest has to last', () => {
    const held = withBlock(0.02).grip('blue', 3);
    expect(judged([held, 5]).status).toMatchObject({ done: 0, value: null });
    expect(judged([withBlock(), 0.2]).status).toMatchObject({ done: 0, value: null });
    expect(judged([withBlock(), 0.3]).status).toMatchObject({ done: 1 });
    expect(judged([withBlock().speed(3, 0.05), 5]).status.value).toBeNull();
  });

  test('a piece that the open hand still touches waits for the hand, but not for ever', () => {
    const touched = finished().touch('robot:blue:mechanism', 'piece:5');
    expect(judged([touched, 1]).status).toMatchObject({
      done: 2,
      task: expect.stringMatching(/hand away/),
    });
    expect(judged([touched, 3]).outcome?.value).toBeGreaterThan(20);
  });
});

describe('a touch is worth 0 and ends the drill', () => {
  test.each([
    ['the wall', 'container:blue:1:wall', /block touches the right wall.*20 points/],
    ['the other tree', 'piece:0', /block touches the other tree.*20 points/],
  ] as const)('%s', (_, other, because) => {
    const aside = other === 'piece:0' ? -0.0335 : 0.0335;
    const { outcome } = judged([withBlock(aside).touch('piece:3', other), 1]);
    expect(outcome).toEqual({ value: 0, because: expect.stringMatching(because) });
  });

  test('close by is not a touch', () => {
    const { status, outcome } = judged([withBlock(0.033), 2]);
    expect(outcome).toBeNull();
    expect(status.value).toBeCloseTo(toWall(0.033), 1);
    expect(status.value).toBeLessThan(1);
  });
});

describe('what cannot be finished any more ends the drill', () => {
  const inGap = X + CONTAINER.topLength / 2 + 0.05;
  test.each([
    [
      'a cone that falls over in the container',
      withBlock().block(4).on(3).cone(5).on(4).tilt(5, 80),
      /cone fell over in the container/,
    ],
    ['a cone that lies on the mat', start().tilt(5, 90), /A cone fell over\. No robot/],
    ['a block that stands on its edge', start().tilt(4, 90), /A block fell over\. No robot/],
    ['the wrong container', start().block(3).inContainer('blue', 2), /out of reach/],
    [
      'the gap between the containers',
      start().move(3, [inGap - start().piece(3).position[0], 0, Z - start().piece(3).position[2]]),
      /out of reach/,
    ],
    ["the other team's side", start().cone(5).onMat(90, 50), /out of reach/],
    ['the first tree falls over', withBlock().tilt(2, 90), /knocked over the other tree/],
    ['a cone on one block', withBlock().cone(5).on(3), /cone goes on top of two blocks/],
    ['a cone on the floor', start().cone(5).inContainer('blue', INDEX, BEST), /cone goes on top/],
    [
      'a block on the rim',
      start().put(3, 'block', [X + BEST, CONTAINER.height + 0.02, Z]),
      /block does not stand in the tree/,
    ],
  ])('%s', (_, shown, because) => {
    expect(judged([shown, 2]).outcome).toEqual({
      value: null,
      because: expect.stringMatching(because),
    });
  });

  test('a hand that breaks in a crash, but not a hard hit without harm', () => {
    const crash = (broken: readonly 'hand'[]) =>
      start().robot('blue', 26, 44, { damage: { hardHits: 1, broken, worn: broken, hitAgo: 0 } });
    expect(judged([crash([]), 2]).outcome).toBeNull();
    expect(judged([crash(['hand']), 0.01]).outcome).toEqual({
      value: null,
      because: 'The hand broke: this run does not count.',
    });
  });

  test('a piece that stands on the mat can be taken again', () => {
    expect(judged([start().cone(5).onMat(30, 30), 5]).outcome).toBeNull();
    expect(judged([start().block(3).onMat(60, 100), 5]).outcome).toBeNull();
  });

  test('a cone that wobbles is not down yet, and one missed contact ends nothing', () => {
    expect(judged([start().tilt(5, 60).speed(5, 0.1), 3]).outcome).toBeNull();
    const missed = finished().part('piece:3', 'piece:4');
    const { outcome } = judged([withBlock().block(4).on(3), 1], [missed, 0.1], [finished(), 1]);
    expect(outcome?.value).toBeGreaterThan(20);
  });
});

describe('at the end of the clock', () => {
  const finish = (shown: Scene) => judged([shown, 0.01]).finish(shown.state(120));

  test('an unfinished tree has no value', () => {
    expect(finish(withBlock())).toEqual({
      value: null,
      because: 'Not finished: 1 of 3 pieces in place.',
    });
    expect(finish(finished().grip('blue', 5)).value).toBeNull();
  });

  test('a tree that stands counts, even if it has not rested long enough', () => {
    expect(finish(finished()).value).toBeCloseTo(toWall(0), 1);
    const touching = finished(0.0335).touch('piece:3', 'container:blue:1:wall');
    expect(finish(touching).value).toBe(0);
  });
});

/** A piece in the hand, high over a spot in the container, `short` metres behind its last place. */
const carried = (
  shown: Scene,
  id: number,
  { aside = 0, before = 0, robotId = OPTIONS.robotId, short = 0, height = 0.25, moving = {} } = {},
): Scene => {
  const [reach] = toolPointIn(getRobot(robotId), 'place-1');
  const [x, z] = [X + BEST + aside, Z + before];
  return shown
    .robot('blue', ...toPlan(x, z + reach), { moving })
    .put(id, shown.piece(id).kind, [x, height, z + short])
    .grip('blue', id, 0);
};
const toPlan = (x: number, z: number): [number, number] => [
  (x + FIELD_SIZE / 2) / inches(1),
  (z + FIELD_SIZE / 2) / inches(1),
];

/** Everything over the floor of the container, `up` metres above the place where it will stand. */
const above = (up: number): { height: number } => ({
  height: CONTAINER.floor + BLOCK.height / 2 + up,
});

describe('the way down', () => {
  const said = (judge: PrecisionJudge) => [judge.status.task, judge.status.keys];
  const opened = (shown: Scene, id: number, moving = {}) =>
    shown
      .robot('blue', 26, 60, { toolPoint: shown.piece(id).position, moving })
      .touch('robot:blue:mechanism', `piece:${id}`);

  test('first the key that takes the hand down, then the key that opens it', () => {
    const [DOWN, OPEN] = ['The same room on all sides? Go down:', 'Let go:'];
    const hold = (up: number) => judged([carried(start(), 3, above(up)), 0.1]);
    expect(said(hold(0.2))).toEqual([DOWN, ['pose:place-1']]);
    expect(said(hold(0.015))).toEqual([DOWN, ['pose:place-1']]);
    expect(said(hold(0.005))).toEqual([OPEN, ['grip']]);
  });

  test('the hand opens only when it does not sink any more, so that nothing falls out', () => {
    const [arm, wrist] = [{ arm: -0.2 }, { wrist: 0.2 }];
    for (const moving of [arm, wrist]) {
      const sinking = judged([carried(start(), 3, { ...above(0.005), moving }), 0.1]);
      expect(sinking.status.keys).toEqual(['pose:place-1']);
      sinking.update(carried(start(), 3, above(0.005)).state(0.2));
      expect(sinking.status.keys).toEqual(['grip']);
    }
  });

  test('the second block and the cone have a ready position of their own', () => {
    const second = judged([withBlock(), 1], [carried(withBlock(), 4), 0.1]);
    expect(second.status.keys).toEqual(['pose:place-2']);
    const blocks = withBlock().block(4).on(3);
    const cone = judged([blocks, 1], [carried(blocks, 5), 0.1]);
    expect(cone.status.keys).toEqual(['pose:place-cone']);
  });

  test('a hand that holds its load a little higher is down, too', () => {
    const shown = carried(start(), 3, above(0.024));
    const [, down] = toolPointIn(getRobot(OPTIONS.robotId), 'place-1');
    shown.grip('blue', 3, down - shown.piece(3).position[1]);
    expect(said(judged([shown, 0.1]))).toEqual(['Let go:', ['grip']]);
  });

  test('the hard level has no ready positions, only the keys for the arm', () => {
    const judge = new PrecisionJudge({ ...OPTIONS, level: 'hard' }, 20);
    judge.update(start().state(0));
    judge.update(carried(start(), 3).state(1));
    expect(judge.status.keys).toEqual(['arm-down']);
    judge.update(opened(withBlock(), 3).state(1.1));
    expect(judge.status.keys).toEqual(['arm-up']);
  });

  test('the hand stays until its fingers stand still', () => {
    const opening = judged([opened(withBlock(), 3, { 'jaw-left': 0.1 }), 1]);
    expect(said(opening)).toEqual(['Wait. The hand opens.', []]);
    opening.update(opened(withBlock(), 3).state(1.2));
    expect(said(opening)).toEqual(['Take the hand away:', ['pose:carry']]);
  });

  test('the open hand has to leave before the next piece, also when the block rests', () => {
    const waiting = opened(withBlock(), 3);
    const { status } = judged([waiting, 0.1]);
    expect([status.task, status.keys]).toEqual(['Take the hand away:', ['pose:carry']]);
    const inside = judged([withBlock(), 1], [waiting, 0.1]);
    expect(inside.status).toMatchObject({ done: 1, task: 'Take the hand away:' });
    const gone = judged([withBlock(), 1]).status;
    expect([gone.task, gone.keys]).toEqual(['Set the next piece on top.', undefined]);
  });
});

describe('a piece that was let go from high up', () => {
  const dropped = (up: number, then: Scene) =>
    judged([carried(start(), 3, above(up)), 0.1], [then, 1]).outcome?.because;

  test('the hint names the height, not the side with the least room', () => {
    expect(dropped(0.19, finished(0.004))).toBe('You let go 19 cm up. Go all the way down first.');
    expect(dropped(0.025, finished(0.004))).toMatch(/^Least room: to the right wall/);
  });

  test('a touch and a fall say it, too', () => {
    const touching = withBlock(0.0335).touch('piece:3', 'container:blue:1:wall');
    expect(dropped(0.19, touching)).toMatch(
      /^You let go 19 cm up\. A block touches the right wall/,
    );
    expect(dropped(0.02, touching)).toMatch(/^A block touches the right wall/);
    const fallen = withBlock().tilt(3, 90);
    expect(dropped(0.1, fallen)).toBe('You let go 10 cm up. The block fell over in the container.');
  });

  test('only the last time counts, and only over the container', () => {
    const high = [carried(start(), 3, above(0.19)), 0.1] as const;
    const low = [carried(start(), 3, above(0.002)), 0.1] as const;
    const away = [start().block(3).inClaw('blue', 40, 60), 0.1] as const;
    const end = [finished(0.004), 1] as const;
    expect(judged(high, low, end).outcome?.because).toMatch(/^Least room/);
    expect(judged(high, away, end).outcome?.because).toMatch(/^Least room/);
  });
});

describe('the rulers under a load', () => {
  test('show the room on all four sides at the height where the block will stand', () => {
    const { status } = judged([carried(start(), 3, { aside: 0.005, before: -0.003 }), 0.1]);
    expect(status.task).toMatch(/same room on all sides/);
    const [tree, right, front, back] = rulers(status.marks);
    const { z } = insideHalf(CONTAINER.floor);
    expect(tree!.mm).toBeCloseTo(toWall(-0.005), 0);
    expect(right!.mm).toBeCloseTo(toWall(0.005), 0);
    expect(front!.mm).toBeCloseTo(1000 * (z + 0.003 - BLOCK.radius), 0);
    expect(back!.mm).toBeCloseTo(1000 * (z - 0.003 - BLOCK.radius), 0);
    expect(right!.from[1]).toBeCloseTo(CONTAINER.floor, 4);
    expect(rulers(status.marks).map(({ tight }) => tight)).toEqual([false, false, false, false]);
  });

  test('look ahead to where a hand comes down that swings forward on its way', () => {
    // The raised hand of the Tree Lifter is 5 cm behind the place where it sets a tree down.
    const robotId = 'tree-lifter';
    const [ahead, behind] = [0, 0.05].map((short) => {
      const judge = new PrecisionJudge({ ...OPTIONS, robotId }, 20);
      judge.update(carried(start(), 3, { robotId, short }).state(1));
      return rulers(judge.status.marks).map(({ mm }) => mm);
    });
    expect(behind).toHaveLength(4);
    behind!.forEach((mm, i) => expect(mm).toBeCloseTo(ahead![i]!, 1));
  });

  test('warn when it gets tight, and stop at 0', () => {
    const tight = rulers(judged([carried(start(), 3, { aside: 0.015 }), 0.1]).status.marks);
    expect(tight.map((ruler) => ruler.tight)).toEqual([false, true, false, false]);
    const over = rulers(judged([carried(start(), 3, { aside: 0.05 }), 0.1]).status.marks);
    expect(over[1]).toMatchObject({ mm: 0, tight: true });
  });

  test('a second block will stand on the first one', () => {
    const { status } = judged([withBlock(), 1], [carried(withBlock(), 4), 0.1]);
    expect(rulers(status.marks)[1]!.from[1]).toBeCloseTo(CONTAINER.floor + BLOCK.height, 4);
  });

  test('a cone has more room than a block', () => {
    const blocks = withBlock().block(4).on(3);
    const { status } = judged([blocks, 1], [carried(blocks, 5), 0.1]);
    expect(rulers(status.marks)[1]!.mm).toBeGreaterThan(
      toWall(0) + 1000 * (BLOCK.radius - CONE.radius),
    );
  });

  test('a cone that comes too early gets no rulers, and the task names what comes first', () => {
    const one = judged([withBlock(), 1], [carried(withBlock(), 5), 0.1]).status;
    expect(one.task).toBe('Not yet. A second block comes first.');
    const none = judged([carried(start(), 5), 0.1]).status;
    expect(none.task).toBe('Not yet. Two blocks come first.');
    expect(rulers(none.marks)).toEqual([]);
    // Only the room of the block that stands there already.
    expect(rulers(one.marks).map(({ mm }) => mm)).toEqual([expect.closeTo(toWall(0), 1)]);
  });

  test('there are none while the load is somewhere else', () => {
    const { status } = judged([start().block(3).inClaw('blue', 40, 60), 0.1]);
    expect(rulers(status.marks)).toEqual([]);
    expect(status.task).toMatch(/Build a tree/);
  });
});
