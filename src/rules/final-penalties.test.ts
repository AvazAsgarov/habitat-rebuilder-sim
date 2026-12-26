/** Penalties for the final state: P-WALL, P-TREE, P-LOOSE, P-HELD, and P-FIELD in the last second. */
import { describe, expect, test } from 'vitest';
import { standing } from '../sim/testing';
import { PhysicsWorld } from '../sim/world';
import { CONTAINER, CONTAINER_SPOTS, insideHalf } from '../spec/field';
import { BLOCK } from '../spec/pieces';
import { inches } from '../spec/units';
import { Referee } from './index';
import { play, rulesOf } from './testing/play';
import { DRIVES, ROBOT_HALF, scene, type Scene } from './testing/scene';

const judge = (built: Scene, team: 'blue' | 'red' = 'blue') =>
  new Referee({ treeValue: 140 }).score(built.state(), team);
const penalties = (built: Scene) =>
  rulesOf(judge(built).items).filter((rule) => rule.startsWith('P-'));

test('P-WALL: a tree that touches the wall keeps its points and loses 20', () => {
  const leaning = scene().tree([1, 2, 3], 'blue', 0).touch('container:blue:0:wall', 'piece:2');
  expect(judge(leaning)).toMatchObject({ earned: 140, endPenalties: -20, total: 120 });
  expect(judge(leaning).items.at(-1)).toMatchObject({ rule: 'P-WALL', pieces: [2], points: -20 });
});

test('P-WALL: a real block one millimetre from the wall costs nothing, one that touches it does', async () => {
  const [x, , z] = CONTAINER_SPOTS[0]!.position;
  const wall = x + insideHalf(CONTAINER.floor).x;
  const judgeAt = async (gap: number) => {
    const world = await PhysicsWorld.create({
      pieces: [standing('block', wall - BLOCK.radius - gap, z, CONTAINER.floor)],
      robots: [],
    });
    for (let i = 0; i < world.rate; i++) world.step({});
    const state = world.observe();
    world.dispose();
    const rules = rulesOf(new Referee({ treeValue: 140 }).score(state, 'blue').items);
    return { rules, gap: wall - BLOCK.radius - state.pieces[0]!.position[0] };
  };
  const near = await judgeAt(0.001);
  expect(near.gap).toBeCloseTo(0.001, 4);
  expect(near.rules).toEqual(['S-BLOCK1']);
  expect((await judgeAt(0)).rules).toEqual(['S-BLOCK1', 'P-WALL']);
});

test('P-WALL: each piece that touches the wall of its container counts once', () => {
  // The world names all four walls of a container as one body, so a corner is one contact.
  const blocks = scene().block(1).inContainer('blue', 0).block(2).inContainer('blue', 1);
  expect(penalties(blocks)).toEqual([]);
  blocks.touch('piece:1', 'container:blue:0:wall').touch('piece:2', 'container:blue:1:wall');
  expect(penalties(blocks)).toEqual(['P-WALL', 'P-WALL']);
});

test('P-WALL: a piece that hangs in the claw does not count', () => {
  const hanging = scene().block(1).inContainer('blue', 0);
  hanging.part('piece:1', 'container:blue:0:floor').move(1, [0, 0.05, 0]);
  hanging.touch('piece:1', 'container:blue:0:wall').grip('blue', 1);
  expect(judge(hanging)).toMatchObject({ earned: 0, endPenalties: 0 });
});

test('P-WALL: a piece leaning on the outside of a container is loose, not a wall contact', () => {
  const outside = scene().block(1).onMat(11, 10).touch('piece:1', 'container:blue:0:wall');
  expect(penalties(outside)).toEqual(['P-LOOSE']);
});

test('a piece balancing on the rim earns nothing and counts once', () => {
  const rim = scene().block(1).inContainer('blue', 0, 0.13);
  rim.part('piece:1', 'container:blue:0:floor').move(1, [0, 0.12, 0]);
  rim.touch('piece:1', 'container:blue:0:wall');
  expect(rulesOf(judge(rim).items)).toEqual(['P-WALL']);
});

test('P-TREE: two trees that touch lose 20 for each touching pair', () => {
  const trees = scene().tree([1, 2, 3], 'blue', 0, -0.05).tree([4, 5, 6], 'blue', 0, 0.05);
  expect(penalties(trees)).toEqual([]);
  expect(penalties(trees.touch('piece:1', 'piece:4'))).toEqual(['P-TREE']);
  expect(penalties(trees.touch('piece:5', 'piece:2'))).toEqual(['P-TREE', 'P-TREE']);
});

describe('P-TREE: a fallen piece that leans on a stack', () => {
  /** The cone or block 9 lies beside the stack that ends with this piece, and touches it. */
  const leaningOn = (built: Scene, kind: 'block' | 'cone', touched: number) =>
    built[kind](9).inContainer('blue', 0, 0.09).tilt(9, 35).touch('piece:9', `piece:${touched}`);
  const stack = (blocks: 1 | 2) => {
    const built = scene().block(1).inContainer('blue', 0);
    return blocks === 2 ? built.block(2).on(1) : built;
  };

  test('costs nothing when it may have come from there: no other tree is touched', () => {
    expect(penalties(leaningOn(stack(2), 'cone', 2))).toEqual([]);
    expect(penalties(leaningOn(stack(1), 'cone', 1))).toEqual([]);
    expect(penalties(leaningOn(stack(1), 'block', 1))).toEqual([]);
  });

  test('costs 20 when the stack already has such a piece', () => {
    expect(penalties(leaningOn(stack(2), 'block', 2))).toEqual(['P-TREE']);
    expect(penalties(leaningOn(scene().tree([1, 2, 3], 'blue', 0), 'cone', 3))).toEqual(['P-TREE']);
  });

  test('costs 20 when another tree stands in the container', () => {
    const two = stack(2).block(4).inContainer('blue', 0, -0.08);
    expect(penalties(leaningOn(two, 'cone', 2))).toEqual(['P-TREE']);
  });
});

test('P-TREE: pieces that touch each other but no tree cost nothing', () => {
  const heap = scene();
  for (const id of [1, 2, 3])
    heap
      .block(id)
      .inContainer('blue', 0, 0.03 * id)
      .tilt(id, 40);
  heap.touch('piece:1', 'piece:2').touch('piece:2', 'piece:3');
  expect(judge(heap).items).toEqual([]);
  const cones = scene().cone(1).inContainer('blue', 0).cone(2).inContainer('blue', 0, 0.063);
  expect(judge(cones.touch('piece:1', 'piece:2')).items).toEqual([]);
});

test('P-TREE: a loose block that touches a tree counts', () => {
  const crowded = scene().tree([1, 2, 3], 'blue', 0, -0.04).block(4).inContainer('blue', 0, 0.036);
  expect(judge(crowded.touch('piece:4', 'piece:1'))).toMatchObject({
    earned: 150,
    endPenalties: -20,
  });
});

test('P-TREE: a cone on a single block, or a third block, belongs to the same stack', () => {
  expect(penalties(scene().block(1).inContainer('blue', 0).cone(2).on(1))).toEqual([]);
  const tower = scene().block(1).inContainer('blue', 0).block(2).on(1).block(3).on(2);
  expect(penalties(tower)).toEqual([]);
  expect(penalties(tower.block(4).inContainer('blue', 0, 0.076))).toEqual([]);
  expect(penalties(tower.touch('piece:4', 'piece:3'))).toEqual(['P-TREE']);
});

test('P-TREE: a stack that leans too far as a whole earns nothing, but does not touch another', () => {
  const leaning = scene().block(1).inContainer('blue', 0).block(2).on(1).tilt(1, 12).tilt(2, 12);
  expect(judge(leaning).items).toEqual([]);
});

test('P-TREE: touching pieces outside a container are not trees', () => {
  const nursery = scene().block(1).onMat(60, 100).block(2).onMat(63, 100);
  expect(penalties(nursery.touch('piece:1', 'piece:2'))).toEqual([]);
});

test('P-TREE: a piece still in the claw that brushes a tree does not count', () => {
  const placing = scene().tree([1, 2, 3], 'blue', 0, -0.05).block(4).inContainer('blue', 0, 0.027);
  placing.part('piece:4', 'container:blue:0:floor').move(4, [0, 0.01, 0]);
  placing.touch('piece:4', 'piece:1').grip('blue', 4);
  expect(judge(placing)).toMatchObject({ earned: 140, endPenalties: 0 });
});

test('P-LOOSE: every piece on the own side costs 50, wherever it lies', () => {
  const loose = scene().block(1).onMat(30, 40).cone(2).onMat(10, 130).block(3).onBumper(20);
  loose.block(4).onMat(30, 100);
  expect(judge(loose)).toMatchObject({ endPenalties: -200, total: -200 });
});

test('P-LOOSE: the nursery is free, and each side pays for its own pieces', () => {
  const field = scene().block(1).onMat(41, 100).block(2).onMat(100, 82).block(3).onMat(80, 40);
  expect(penalties(field)).toEqual([]);
  expect(rulesOf(judge(field, 'red').items)).toEqual(['P-LOOSE']);
});

test('P-LOOSE: a piece in a container or in the claw is not loose', () => {
  const tidy = scene().cone(1).inContainer('blue', 0).block(2).inClaw('blue', 30, 40);
  expect(penalties(tidy)).toEqual([]);
});

test('P-LOOSE: a whole stack in the claw is not loose', () => {
  const stack = scene().block(1).inClaw('blue', 30, 40).block(2).on(1).cone(3).on(2);
  expect(penalties(stack)).toEqual([]);
});

test('P-LOOSE: a piece on the mat below a rim lies outside the container', () => {
  // The containers get narrower towards the bottom: 5 inches is under the rim, beside the wall.
  expect(penalties(scene().cone(1).onMat(5, 3.8))).toEqual(['P-LOOSE']);
});

test('P-LOOSE: pieces on the deck are not loose', () => {
  const tray = scene().robot('blue', 30, 40).block(1).onDeck('blue', 30, 40).cone(2).on(1);
  expect(penalties(tray)).toEqual(['P-HELD', 'P-HELD']);
});

test('P-LOOSE: a held piece that brushes the outside of a container is not loose', () => {
  const brushing = scene().cone(1).inClaw('blue', 11, 10).touch('piece:1', 'container:blue:0:wall');
  expect(penalties(brushing)).toEqual([]);
});

test('P-LOOSE: a piece the claw only drags over the mat is loose', () => {
  const dragged = scene().block(1).onMat(30, 40).touch('robot:blue:mechanism', 'piece:1');
  expect(penalties(dragged)).toEqual(['P-LOOSE']);
});

test('P-LOOSE: a piece that left the field is not lying on it', () => {
  expect(penalties(scene().block(1).onMat(-10, 40))).toEqual([]);
});

describe('P-HELD: a piece that the robot still holds at the end', () => {
  /** Three pieces in the claw of a robot that stands here, in plan inches. */
  const loaded = (x: number, y: number, options = {}) => {
    const built = scene()
      .robot('blue', x, y, options)
      .block(1)
      .inClaw('blue', x, y - 12);
    return built.block(2).on(1).cone(3).on(2);
  };
  const half = ROBOT_HALF[0] / inches(1);

  test('costs 50 each, like a loose one, wherever the robot stands', () => {
    for (const [x, y] of [
      [30, 50],
      [30, 76],
      [20, 110],
      [100, 50],
    ] as const) {
      const score = judge(loaded(x, y));
      expect(rulesOf(score.items), `${x}, ${y}`).toEqual(['P-HELD', 'P-HELD', 'P-HELD']);
      expect(score).toMatchObject({ endPenalties: -150, total: -150 });
      expect(judge(loaded(x, y), 'red').items).toEqual([]);
    }
  });

  test('costs nothing when the robot is completely inside the nursery', () => {
    expect(penalties(loaded(60, 110))).toEqual([]);
    // Its arm may reach out over the bumper, as long as the drivetrain is inside.
    expect(penalties(loaded(60, 81 + half + 0.1))).toEqual([]);
    expect(penalties(loaded(60, 81 + half - 0.1))).toHaveLength(3);
    expect(penalties(loaded(40.5 + half + 0.1, 110))).toEqual([]);
    expect(penalties(loaded(40.5 + half - 0.1, 110))).toHaveLength(3);
  });

  test('costs nothing when it stands in a container already and the hand is only still closed', () => {
    const stack = () =>
      scene().robot('blue', 10, 20).block(1).inContainer('blue', 0).block(2).on(1);
    expect(judge(stack().grip('blue', 1))).toMatchObject({ endPenalties: 0 });
    // It is not let go, so it earns nothing either.
    expect(judge(stack().cone(3).on(2).grip('blue', 3))).toMatchObject({ total: 40 });
    expect(judge(stack().grip('blue', 2))).toMatchObject({ total: 10 });
  });

  test('costs 50 when it hangs in a container without standing on anything', () => {
    const hangs = scene().robot('blue', 10, 20).block(1).inContainer('blue', 0);
    hangs.part('piece:1', 'container:blue:0:floor').move(1, [0, 0.02, 0]).grip('blue', 1);
    expect(judge(hangs)).toMatchObject({ earned: 0, total: -50 });
  });

  test('does not count towards the three loose pieces', () => {
    const three = loaded(30, 50)
      .block(4)
      .onMat(5, 90)
      .block(5)
      .onMat(5, 100)
      .block(6)
      .onMat(5, 110);
    expect(judge(three)).toMatchObject({ endPenalties: 6 * -50 });
  });

  test('costs nothing before the match is over', () => {
    const { endPenalties, total } = new Referee({ treeValue: 140 }).scoreSoFar(
      loaded(30, 50).state(),
      'blue',
    );
    expect({ endPenalties, total }).toEqual({ endPenalties: 0, total: 0 });
  });
});

describe('P-FIELD at the end', () => {
  const strewn = (count: number) => {
    const built = scene().robot('blue', 70, 100, DRIVES);
    for (let id = 0; id < count; id++) built.block(id).onMat(10 + 6 * id, 50);
    return built;
  };
  /** What the last second changes: before it three pieces lie loose. */
  const end = (...parts: Parameters<typeof play>[1][]) => {
    const referee = new Referee({ treeValue: 140 });
    const during = rulesOf(play(referee, [1, strewn(3)], ...parts));
    const last = parts.at(-1)![1].state(99);
    const { items, total } = referee.score(last, 'blue');
    const atEnd = items.filter(({ rule }) => rule === 'P-FIELD');
    return { during, atEnd, total, before: referee.scoreSoFar(last, 'blue').total };
  };

  test('a fourth piece of the last second costs the 300 too', () => {
    const { during, atEnd, total, before } = end([0.5, strewn(4)]);
    expect(during).toEqual([]);
    expect(atEnd).toMatchObject([{ points: -300, pieces: [0, 1, 2, 3] }]);
    expect(total).toBe(4 * -50 - 300);
    // It may still be picked up in time, so nobody hears of it before the end.
    expect(before).toBe(4 * -50);
  });

  test('three pieces do not, nor a fourth that was picked up again', () => {
    expect(end([1, strewn(3)])).toMatchObject({ atEnd: [], total: -150 });
    expect(end([0.5, strewn(4)], [0.1, strewn(3)])).toMatchObject({ atEnd: [], total: -150 });
  });

  test('what was charged already is not charged again', () => {
    const charged = end([1.5, strewn(4)], [0.5, strewn(6)]);
    expect(charged).toMatchObject({ during: ['P-FIELD'], atEnd: [], total: 6 * -50 - 300 });
    // After a second with three pieces it is a new occurrence.
    const again = end([1.5, strewn(4)], [1.5, strewn(3)], [0.5, strewn(4)]);
    expect(again).toMatchObject({ during: ['P-FIELD'], total: 4 * -50 - 600 });
    expect(again.atEnd).toHaveLength(1);
  });
});
