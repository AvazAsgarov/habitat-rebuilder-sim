/** What a new player can build with, as the display is told: stacks that wait, and stray pieces. */
import { describe, expect, test } from 'vitest';
import { Referee } from './index';
import { scene, type Scene } from './testing/scene';

const referee = new Referee({ treeValue: 140 });
const building = (built: Scene, team: 'blue' | 'red' = 'blue') =>
  referee.building(built.state(), team);

describe('blocks that wait in a container', () => {
  const two = (container = 0) => scene().block(0).inContainer('blue', container).block(1).on(0);

  test('are those of the highest stack that can still grow', () => {
    expect(building(scene()).blocks).toBe(0);
    expect(building(scene().block(0).inContainer('blue', 0)).blocks).toBe(1);
    expect(building(two()).blocks).toBe(2);
    expect(building(two().block(2).inContainer('blue', 1)).blocks).toBe(2);
    expect(building(two(), 'red').blocks).toBe(0);
  });

  test('do not count below a cone, and not in a hand', () => {
    expect(building(scene().tree([0, 1, 2], 'blue', 0)).blocks).toBe(0);
    expect(building(scene().block(0).inContainer('blue', 0).cone(1).on(0)).blocks).toBe(0);
    // The hand is still at the upper one, so nothing can come on top.
    expect(building(two().grip('blue', 1)).blocks).toBe(0);
  });
});

describe('a cone on blocks in the nursery', () => {
  const stack = (blocks: number, yIn = 90) => {
    const built = scene().robot('blue', 100, 110).block(0).onMat(70, yIn);
    for (let id = 1; id < blocks; id++) built.block(id).on(id - 1);
    return built.cone(9).on(blocks - 1);
  };

  test('is ready to be taken as a whole, also with the hand around the lowest block', () => {
    expect(building(stack(1)).ready).toBe(1);
    expect(building(stack(2)).ready).toBe(2);
    expect(building(stack(2).grip('blue', 0)).ready).toBe(2);
  });

  test('is not ready in the air, behind the bumper, or for a hand that holds something else', () => {
    expect(building(stack(2).part('mat', 'piece:0')).ready).toBe(0);
    expect(building(stack(2, 30)).ready).toBe(0);
    expect(building(stack(2).block(5).inClaw('blue', 100, 90)).ready).toBe(0);
    expect(building(scene().block(0).onMat(70, 90).block(1).on(0)).ready, 'no cone').toBe(0);
  });
});

test('stray pieces lie between the bumper and the own containers', () => {
  const built = scene().block(0).onMat(20, 30).cone(1).onMat(40, 30).tilt(1, 90);
  // One beside the nursery costs as much, but it lies on the way of nobody who comes back.
  built.block(2).onMat(15, 100).block(3).onMat(100, 30).block(4).inContainer('blue', 0);
  expect(building(built).strays).toEqual([
    { kind: 'block', isUpright: true },
    { kind: 'cone', isUpright: false },
  ]);
  expect(building(built, 'red').strays).toEqual([{ kind: 'block', isUpright: true }]);
});
