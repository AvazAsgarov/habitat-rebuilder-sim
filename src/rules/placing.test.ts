/** Points for placed pieces: S-BLOCK1, S-BLOCK2, S-CONE, S-TREE. */
import { expect, test } from 'vitest';
import { BLOCK, CONE } from '../spec/pieces';
import type { TreeValue } from '../spec/rules';
import { Referee } from './index';
import { rulesOf } from './testing/play';
import { scene, type Scene } from './testing/scene';

const judge = (built: Scene, treeValue: TreeValue = 140) =>
  new Referee({ treeValue }).score(built.state(), 'blue');
const rules = (built: Scene) => rulesOf(judge(built).items);

const twoBlocks = () => scene().block(1).inContainer('blue', 0).block(2).on(1);
const tree = () => scene().tree([1, 2, 3], 'blue', 0);

test('a block on the container floor earns 10', () => {
  const score = judge(scene().block(1).inContainer('blue', 0));
  expect(rulesOf(score.items)).toEqual(['S-BLOCK1']);
  expect(score.items[0]!.pieces).toEqual([1]);
  expect(score).toMatchObject({ team: 'blue', earned: 10, endPenalties: 0, total: 10, trees: 0 });
});

test('a block upside down is still an upright block', () => {
  expect(rules(scene().block(1).inContainer('blue', 0).tilt(1, 180))).toEqual(['S-BLOCK1']);
  expect(rules(tree().tilt(1, 180).tilt(2, 180))).toHaveLength(4);
});

test('upright means within 10 degrees', () => {
  expect(rules(scene().block(1).inContainer('blue', 0).tilt(1, 9.5))).toEqual(['S-BLOCK1']);
  expect(rules(scene().block(1).inContainer('blue', 0).tilt(1, 10.5))).toEqual([]);
});

test('a block above the container floor that does not touch it earns nothing', () => {
  const falling = scene().block(1).inContainer('blue', 0);
  falling.move(1, [0, 0.005, 0]).part('piece:1', 'container:blue:0:floor');
  expect(rules(falling)).toEqual([]);
});

test('a block that the closed hand still holds is not placed, one it only touches is', () => {
  const placed = () => scene().block(1).inContainer('blue', 0);
  expect(rules(placed().grip('blue', 1))).toEqual([]);
  expect(rules(placed().touch('robot:blue:mechanism', 'piece:1'))).toEqual(['S-BLOCK1']);
});

test('a tree that stands by itself counts, also when a robot brushes it', () => {
  for (const team of ['blue', 'red'] as const) {
    for (const id of [1, 2, 3]) {
      const brushed = tree().robot(team, 20, 20).touch(`robot:${team}:mechanism`, `piece:${id}`);
      expect(judge(brushed)).toMatchObject({ earned: 140, endPenalties: 0 });
    }
  }
});

test("the opponent's hand around a standing tree takes no points away", () => {
  expect(judge(tree().grip('red', 3)).total).toBe(140);
  const lifted = tree().part('piece:2', 'piece:3').move(3, [0, 0.05, 0]).grip('red', 3);
  expect(judge(lifted).total).toBe(40);
});

test('a second block on the first earns 30 more', () => {
  expect(judge(twoBlocks()).earned).toBe(40);
  expect(rules(twoBlocks())).toEqual(['S-BLOCK1', 'S-BLOCK2']);
});

test('the second block counts by its support, not by its place alone', () => {
  expect(rules(twoBlocks().part('piece:1', 'piece:2'))).toEqual(['S-BLOCK1']);
  expect(rules(twoBlocks().move(2, [0, 0.0025, 0]))).toEqual(['S-BLOCK1', 'S-BLOCK2']);
  expect(rules(twoBlocks().move(2, [0, 0.0035, 0]))).toEqual(['S-BLOCK1']);
});

test('a piece that leans on its lower edge stands as long as it leans less than 10 degrees', () => {
  // Resting on its edge, the middle of a leaning piece is higher than that of a flat one.
  const leaning = (id: 2 | 3, degrees: number) => {
    const radius = id === 2 ? BLOCK.radius : CONE.radius;
    const rise = radius * Math.sin((degrees * Math.PI) / 180);
    const built = twoBlocks();
    if (id === 3) built.cone(3).on(2);
    return rules(built.tilt(id, degrees).move(id, [0, rise, 0]));
  };
  expect(leaning(2, 5)).toEqual(['S-BLOCK1', 'S-BLOCK2']);
  expect(leaning(2, 9.5)).toEqual(['S-BLOCK1', 'S-BLOCK2']);
  expect(leaning(2, 10.5)).toEqual(['S-BLOCK1']);
  expect(leaning(3, 9.5)).toContain('S-CONE');
  expect(leaning(3, 10.5)).toEqual(['S-BLOCK1', 'S-BLOCK2']);
});

test("the second block's centre must lie above the first", () => {
  const shifted = (shift: number) => scene().block(1).inContainer('blue', 0).block(2).on(1, shift);
  expect(rules(shifted(0.037))).toEqual(['S-BLOCK1', 'S-BLOCK2']);
  expect(rules(shifted(0.039))).not.toContain('S-BLOCK2');
});

test('a stack that leans as a whole counts while it leans less than 10 degrees', () => {
  // Both blocks tilt by 8 degrees; the upper one sits off centre, so its middle is much higher.
  const leaning = twoBlocks().tilt(1, 8).tilt(2, 8);
  const slope = Math.sin((8 * Math.PI) / 180);
  leaning.move(2, [0.025, 0.025 * slope, 0]);
  expect(rules(leaning)).toEqual(['S-BLOCK1', 'S-BLOCK2']);
});

test('a second block or a cone that leans too far earns nothing', () => {
  expect(rules(tree().tilt(2, 10.5))).toEqual(['S-BLOCK1']);
  expect(rules(tree().tilt(3, 10.5))).toEqual(['S-BLOCK1', 'S-BLOCK2']);
});

test('a finished tree is worth 140, or 90 as on the poster', () => {
  expect(judge(tree())).toMatchObject({ earned: 140, total: 140, trees: 1 });
  expect(rules(tree())).toEqual(['S-BLOCK1', 'S-BLOCK2', 'S-CONE', 'S-TREE']);
  expect(judge(tree(), 90)).toMatchObject({ earned: 90, total: 90, trees: 1 });
});

test('a cone needs two blocks under it', () => {
  expect(rules(scene().block(1).inContainer('blue', 0).cone(3).on(1))).toEqual(['S-BLOCK1']);
  expect(rules(scene().cone(3).inContainer('blue', 0))).toEqual([]);
});

test('a cone must stand on its base', () => {
  expect(rules(tree().tilt(3, 9.5))).toContain('S-CONE');
  expect(rules(tree().tilt(3, 180))).toEqual(['S-BLOCK1', 'S-BLOCK2']);
});

test('a cone still in the claw earns nothing, the blocks below it do', () => {
  const score = judge(tree().grip('blue', 3));
  expect(score).toMatchObject({ earned: 40, endPenalties: 0, trees: 0 });
});

test('a cone on three blocks earns nothing', () => {
  const tower = scene().block(1).inContainer('blue', 0).block(2).on(1).block(3).on(2).cone(4).on(3);
  expect(rules(tower)).toEqual(['S-BLOCK1', 'S-BLOCK2']);
});

test('a stack outside the containers earns nothing', () => {
  const outside = scene().block(1).onMat(20, 40).block(2).on(1).cone(3).on(2);
  expect(judge(outside).earned).toBe(0);
});

test('points go to the team that owns the container', () => {
  const state = scene().tree([1, 2, 3], 'red', 2).state();
  const referee = new Referee({ treeValue: 140 });
  expect(referee.score(state, 'red').earned).toBe(140);
  expect(referee.score(state, 'blue').earned).toBe(0);
});

test('a full side of eight trees is worth 1120', () => {
  const full = scene();
  for (let c = 0; c < 4; c++) {
    full.tree([c * 6, c * 6 + 1, c * 6 + 2], 'blue', c, -0.05);
    full.tree([c * 6 + 3, c * 6 + 4, c * 6 + 5], 'blue', c, 0.05);
  }
  expect(judge(full)).toMatchObject({ total: 1120, trees: 8 });
});

test('only the best two stacks of a container count', () => {
  const three = scene()
    .block(9)
    .inContainer('blue', 0, 0.08)
    .tree([1, 2, 3], 'blue', 0, -0.08)
    .tree([4, 5, 6], 'blue', 0, 0);
  expect(judge(three)).toMatchObject({ earned: 280, trees: 2 });
});

test('a block that lies across two blocks counts once', () => {
  const bridge = scene()
    .block(1)
    .inContainer('blue', 0, -0.038)
    .block(2)
    .inContainer('blue', 0, 0.038);
  bridge.block(3).on(1, 0.038).touch('piece:3', 'piece:2');
  expect(judge(bridge).earned).toBe(50);
});

test('two blocks on one block cannot share it', () => {
  const crowded = scene().block(1).inContainer('blue', 0);
  crowded.block(2).on(1, -0.03).block(3).on(1, 0.03);
  expect(rules(crowded).filter((rule) => rule === 'S-BLOCK2')).toHaveLength(1);
});
