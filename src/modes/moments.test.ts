import { describe, expect, test } from 'vitest';
import { DRIVES, scene, type Scene } from '../rules/testing/scene';
import type { Team } from '../spec/field';
import type { TreeValue } from '../spec/rules';
import { Scoreboard } from './scoreboard';
import type { Moment } from './types';

const RATE = 120;
type Part = readonly [seconds: number, scene: Scene];

/** Shows one scene after the other, each for some seconds, and ends the match with the last one. */
function follow(parts: readonly Part[], treeValue: TreeValue = 140) {
  const board = new Scoreboard(parts[0]![1].state(0), treeValue);
  let tick = 0;
  for (const [seconds, shown] of parts) {
    for (let end = tick + Math.round(seconds * RATE); tick < end;) {
      tick += 1;
      board.watch({ ...shown.state(tick / RATE), tick });
    }
  }
  const { moments } = board.takeNews();
  board.settle({ ...parts.at(-1)![1].state(tick / RATE), tick }, tick / RATE, true);
  return { moments, late: board.takeNews().moments, scores: board.scores };
}

const moments = (...parts: Part[]): readonly Moment[] => follow(parts).moments;
const brief = (all: readonly Moment[]) =>
  all.map(({ kind, team, points, rule }) => [kind, team, points, rule]);

const start = () => scene().robot('blue', 12, 129, DRIVES);
const duel = () => start().robot('red', 129, 129, DRIVES);
const oneBlock = () => start().block(1).inContainer('blue', 0);
const twoBlocks = () => oneBlock().block(2).on(1);
const tree = () => start().tree([1, 2, 3], 'blue', 0);

describe('points on the field', () => {
  test('a placed block is one gain, at its place', () => {
    const [gain, ...more] = moments([1, start()], [1, oneBlock()]);
    expect(gain).toMatchObject({ kind: 'gain', team: 'blue', points: 10, rule: 'S-BLOCK1' });
    expect(gain!.at).toEqual(oneBlock().piece(1).position);
    expect(gain!.time).toBeGreaterThan(1);
    expect(gain!.time).toBeLessThan(1.4);
    expect(more).toEqual([]);
  });

  test('building a tree piece by piece', () => {
    const all = moments([1, start()], [1, oneBlock()], [1, twoBlocks()], [1, tree()]);
    expect(brief(all)).toEqual([
      ['gain', 'blue', 10, 'S-BLOCK1'],
      ['gain', 'blue', 30, 'S-BLOCK2'],
      // The cone and the bonus are one event: a finished tree.
      ['gain', 'blue', 100, 'S-TREE'],
    ]);
    expect(all[2]!.at).toEqual(tree().piece(3).position);
    // The last block and the cone made it a tree, but its first block belongs to it as well.
    expect(all.map(({ pieces }) => [...pieces].sort())).toEqual([[1], [2], [1, 2, 3]]);
  });

  test('a finished tree is recognised with 90 points as well', () => {
    const { moments: all } = follow(
      [
        [1, twoBlocks()],
        [1, tree()],
      ],
      90,
    );
    expect(brief(all)).toEqual([['gain', 'blue', 50, 'S-TREE']]);
  });

  test('a tree that is set down in one go is one gain', () => {
    // The claw lets go of one piece after the other.
    const parts: Part[] = [
      [1, start()],
      [0.05, oneBlock()],
      [0.1, twoBlocks()],
      [1, tree()],
    ];
    expect(brief(moments(...parts))).toEqual([['gain', 'blue', 140, 'S-TREE']]);
  });

  test('a tree that falls over takes its points back, once', () => {
    const fallen = oneBlock().block(2).onMat(60, 100).cone(3).onMat(62, 100);
    const all = moments([1, tree()], [0.1, twoBlocks()], [1, fallen]);
    expect(brief(all)).toEqual([['loss', 'blue', -130, 'S-TREE']]);
    expect(all[0]!.at).toEqual(tree().piece(3).position);
    expect([...all[0]!.pieces].sort()).toEqual([1, 2, 3]);
  });

  test('a loose piece costs points and gives them back when it is picked up', () => {
    const loose = start().block(1).onMat(10, 50);
    const picked = start().block(1).inClaw('blue', 10, 50);
    expect(brief(moments([1, start()], [1, loose], [1, picked]))).toEqual([
      ['loss', 'blue', -50, 'P-LOOSE'],
      ['gain', 'blue', 50, 'P-LOOSE'],
    ]);
  });

  test('a loose piece that was pushed around is gone from where it lay last', () => {
    const at = (y: number) => start().block(1).onMat(10, y);
    const [, gain] = moments([1, start()], [1, at(50)], [1, at(60)], [1, start()]);
    expect(gain!.at).toEqual(at(60).piece(1).position);
  });

  test('each penalty of the final state has its own place', () => {
    const touching = twoBlocks().touch('piece:1', 'container:blue:0:wall');
    const all = moments([1, twoBlocks()], [1, touching.block(5).onMat(10, 50)]);
    expect(brief(all)).toEqual([
      ['loss', 'blue', -20, 'P-WALL'],
      ['loss', 'blue', -50, 'P-LOOSE'],
    ]);
  });

  test('what lies there at the start is not news', () => {
    expect(moments([2, tree()])).toEqual([]);
    expect(moments([2, tree().robot('red', 129, 129, DRIVES)])).toEqual([]);
  });
});

describe('trembling is not news', () => {
  const alternate = (times: number, a: Part, b: Part): Part[] =>
    Array.from({ length: times }, () => [a, b]).flat();

  test('a tree that is finished and lost within a blink', () => {
    expect(moments([1, twoBlocks()], [0.15, tree()], [1, twoBlocks()])).toEqual([]);
  });

  test('a claw that brushes a finished tree', () => {
    const brushed = () => tree().touch('robot:blue:mechanism', 'piece:3');
    const parts = alternate(20, [0.1, brushed()], [0.05, tree()]);
    expect(moments([1, tree()], ...parts, [0.4, brushed()], [1, tree()])).toEqual([]);
  });

  test('a contact that comes and goes until it stays', () => {
    const at = (touching: boolean) =>
      touching ? oneBlock().touch('piece:1', 'container:blue:0:wall') : oneBlock();
    const parts = alternate(30, [0.03, at(true)], [0.04, at(false)]);
    expect(moments([1, oneBlock()], ...parts, [1, at(false)])).toEqual([]);
    expect(brief(moments([1, oneBlock()], ...parts, [1, at(true)]))).toEqual([
      ['loss', 'blue', -20, 'P-WALL'],
    ]);
  });
});

test('at the end nothing waits any longer, and all points add up to the score', () => {
  const crossing = scene().robot('blue', 72, 50, DRIVES).tree([1, 2, 3], 'blue', 0);
  const last = tree().block(7).inContainer('blue', 1).block(8).onMat(10, 50);
  const {
    moments: during,
    late,
    scores,
  } = follow([
    [1, start()],
    [1, crossing],
    [0.1, last],
  ]);
  expect(brief(during)).toEqual([
    ['penalty', 'blue', -50, 'P-CROSS'],
    ['gain', 'blue', 140, 'S-TREE'],
  ]);
  expect(brief(late)).toEqual([
    ['gain', 'blue', 10, 'S-BLOCK1'],
    ['loss', 'blue', -50, 'P-LOOSE'],
  ]);
  const sum = [...during, ...late].reduce((total, { points }) => total + points, 0);
  expect(sum).toBe(scores.blue!.total);
  expect(sum).toBe(50);
});

test('a push is still a push when it is news', () => {
  const velocity = [0.1, 0, 0] as const;
  const pushed = scene()
    .robot('blue', 60, 110, { heading: 0, velocity, drive: { forward: 1 } })
    .robot('red', 80, 110, { heading: 180, velocity })
    .touch('robot:blue:drivetrain', 'robot:red:mechanism');
  expect(moments([1, pushed])).toMatchObject([{ rule: 'P-HIT', byPush: true }]);
});

describe('the lead', () => {
  /** Red and blue with this many blocks in containers of their own. */
  const blocks = (blue: number, red: number): Scene => {
    const built = duel();
    for (let i = 0; i < blue; i++) built.block(i).inContainer('blue', i);
    for (let i = 0; i < red; i++) built.block(10 + i).inContainer('red', i);
    return built;
  };
  const leads = (...parts: Part[]): Team[] =>
    moments(...parts)
      .filter(({ kind }) => kind === 'lead')
      .map(({ team }) => team);

  test('changes when a team goes ahead, not when it draws level', () => {
    expect(leads([1, blocks(0, 0)], [1, blocks(1, 0)], [1, blocks(1, 1)])).toEqual(['blue']);
    expect(leads([1, blocks(1, 1)], [1, blocks(1, 2)], [1, blocks(3, 2)])).toEqual(['red', 'blue']);
  });

  test('is not announced again after a draw', () => {
    const parts: Part[] = [
      [1, blocks(1, 0)],
      [1, blocks(1, 1)],
      [1, blocks(2, 1)],
    ];
    expect(leads([1, blocks(0, 0)], ...parts)).toEqual(['blue']);
    // A team that is ahead from the start is not news either.
    expect(leads(...parts)).toEqual([]);
  });

  test('comes together with the points that decide it', () => {
    const all = moments([1, blocks(0, 0)], [1, blocks(0, 1)]);
    expect(all.map(({ kind, team }) => [kind, team])).toEqual([
      ['gain', 'red'],
      ['lead', 'red'],
    ]);
    expect(all[1]).toMatchObject({ points: 0, rule: null, at: null, time: all[0]!.time });
  });

  test("the other team's penalty is not a lead while nobody has any points", () => {
    const loose = duel().block(1).onMat(10, 50);
    expect(leads([1, duel()], [1, loose], [1, duel()], [1, loose])).toEqual([]);
  });

  test('there is none for one team alone', () => {
    expect(leads([1, start()], [1, tree()])).toEqual([]);
  });
});
