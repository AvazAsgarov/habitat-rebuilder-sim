/** What a robot holds: the one definition that all rules about carried and loose pieces share. */
import { describe, expect, test } from 'vitest';
import { ROBOTS } from '../robots';
import { landingPoint } from '../robots/placing';
import { createWorld } from '../sim';
import { standing } from '../sim/testing';
import { IDLE } from '../sim/types';
import type { PieceKind } from '../spec/pieces';
import { isOpening } from './hands';
import { Referee } from './index';
import { rulesOf } from './testing/play';
import { scene, type Scene } from './testing/scene';

const referee = new Referee({ treeValue: 140 });
const held = (built: Scene, team: 'blue' | 'red' = 'blue') =>
  [...referee.heldPieces(built.state(), team)].sort();
const loose = (built: Scene) => referee.loosePieces(built.state(), 'blue').sort();

/** On the blue side: a block in the closed claw and more blocks on top of it. */
const carrying = (count: number) => {
  const built = scene().robot('blue', 30, 60).block(0).inClaw('blue', 30, 50);
  for (let id = 1; id < count; id++) built.block(id).on(id - 1);
  return built;
};

test('a stack in the claw is held as a whole, and only by the robot that has it', () => {
  expect(held(carrying(3))).toEqual([0, 1, 2]);
  expect(held(carrying(3), 'red')).toEqual([]);
  expect(loose(carrying(3))).toEqual([]);
});

test('a piece that the claw drags over the ground is loose, the pieces above it are held', () => {
  for (const ground of ['mat', 'bumper'] as const) {
    const dragging = carrying(3).touch('piece:0', ground);
    expect(held(dragging)).toEqual([1, 2]);
    expect(loose(dragging)).toEqual([0]);
  }
});

test('a held piece that brushes a wall or pushes another piece stays held', () => {
  expect(held(carrying(2).touch('piece:0', 'container:blue:0:wall'))).toEqual([0, 1]);
  expect(held(carrying(2).touch('piece:1', 'container:blue:0:wall'))).toEqual([0, 1]);
  const pushing = carrying(1).block(7).onMat(30, 47).touch('piece:0', 'piece:7');
  expect(held(pushing)).toEqual([0]);
});

test('a piece on the deck is held, and so is one on top of it', () => {
  const tray = scene().robot('blue', 30, 60).block(1).onDeck('blue', 30, 60).cone(2).on(1);
  expect(held(tray)).toEqual([1, 2]);
  expect(loose(tray)).toEqual([]);
});

test('pushing a piece over the mat is not holding it', () => {
  const pushed = scene().robot('blue', 30, 60).block(1).onMat(30, 50).block(2).on(1);
  pushed.touch('robot:blue:drivetrain', 'piece:1').touch('robot:blue:mechanism', 'piece:2');
  expect(held(pushed)).toEqual([]);
  expect(loose(pushed)).toEqual([1, 2]);
});

test('a piece that falls past the claw touches a held piece, but does not rest on it', () => {
  const passing = carrying(1)
    .block(7)
    .inClaw('blue', 33, 50)
    .part('robot:blue:mechanism', 'piece:7');
  expect(held(passing.touch('piece:7', 'piece:0'))).toEqual([0]);
});

test('a piece on the rim that the robot only brushes is not held', () => {
  const rim = scene().robot('blue', 30, 60).block(1).inContainer('blue', 0, 0.13);
  rim.part('piece:1', 'container:blue:0:floor').move(1, [0, 0.12, 0]);
  rim.touch('piece:1', 'container:blue:0:wall').touch('robot:blue:mechanism', 'piece:1');
  expect(held(rim)).toEqual([]);
  expect(rulesOf(referee.score(rim.state(), 'blue').items)).toEqual(['P-WALL']);
});

test('a closed claw that nudges a standing piece from outside does not hold it', () => {
  const tree = () => scene().robot('blue', 30, 60).tree([1, 2, 3], 'blue', 0);
  expect(held(tree().grip('blue', 3))).toEqual([3]);
  const nudged = tree().grip('blue', 3).move(3, [0.03, 0, 0]);
  expect(held(nudged)).toEqual([]);
  // The fingers have closed over the tree and rest on its tip.
  expect(referee.score(tree().grip('blue', 3, 0.08).state(), 'blue').earned).toBe(140);
  expect(referee.score(tree().grip('blue', 3).state(), 'blue').earned).toBe(40);
});

test('the hand still opens as long as a piece between its fingers moves', () => {
  const opened = (id: number, speed: number, gripClosed = false) => {
    const built = scene().block(0).inContainer('blue', 0).block(1).onMat(100, 40);
    const [x, , z] = built.piece(0).position;
    built.robot('blue', 60, 110, { toolPoint: [x, 0.1, z], gripClosed }).speed(id, speed);
    return isOpening(built.state(), 'blue');
  };
  expect(opened(0, 0.02)).toBe(true);
  expect(opened(0, 0.005)).toBe(false);
  expect(opened(1, 0.5), 'a piece far from the hand').toBe(false);
  expect(opened(0, 0.02, true), 'a closed hand').toBe(false);
});

describe.each(ROBOTS)('$name opens its hand', (robot) => {
  test('from the first moment until the fingers are out and stand still', async () => {
    const pose = { x: 0, z: 1, heading: 0 };
    const world = await createWorld({
      pieces: [],
      robots: [{ team: 'blue', robotId: robot.id, pose }],
    });
    const after = (seconds: number, grip: boolean) => {
      for (let i = 0; i < seconds * world.rate; i++) world.step({ blue: { ...IDLE, grip } });
      return world.observe();
    };
    expect(isOpening(after(1, true), 'blue'), 'closed').toBe(false);
    let state = after(1 / world.rate, false);
    let seconds = 0;
    while (isOpening(state, 'blue')) {
      state = after(1 / world.rate, false);
      seconds += 1 / world.rate;
    }
    for (const id of robot.gripper.joints) {
      const { position, target } = state.robots[0]!.joints[id]!;
      expect(Math.abs(position - target)).toBeLessThan(0.001);
    }
    expect(seconds).toBeGreaterThan(0.15);
    expect(seconds).toBeLessThan(0.6);
    expect(isOpening(after(1, false), 'blue'), 'open').toBe(false);
    world.dispose();
  });
});

describe.each(ROBOTS)('$name closes its hand', (robot) => {
  const at = { x: 0, z: 1 };
  /** The hand goes down over this place, closes, and stays there. */
  const closesOver = async (kind: PieceKind | null) => {
    const [ahead] = landingPoint(robot);
    const world = await createWorld({
      pieces: kind ? [standing(kind, at.x + ahead, at.z)] : [],
      robots: [
        {
          ...{ team: 'blue', robotId: robot.id, pose: { ...at, heading: 0 } },
          arm: kind === 'cone' ? 'pickup-cone' : 'pickup-block',
        },
      ],
    });
    const seen: boolean[] = [];
    const step = (seconds: number, grip: boolean) => {
      for (let i = 0; i < seconds * world.rate; i++) {
        world.step({ blue: { ...IDLE, grip } });
        seen.push(referee.isHandShut(world.observe(), 'blue'));
      }
      return seen.splice(0);
    };
    const [open, closed, openAgain] = [step(0.3, false), step(1.5, true), step(0.3, false)];
    world.dispose();
    return { open, closed, openAgain };
  };

  test('and it is shut once it stands still with nothing in it', async () => {
    const { open, closed, openAgain } = await closesOver(null);
    expect(open).not.toContain(true);
    expect(closed[0]).toBe(false);
    expect(closed.at(-1)).toBe(true);
    // Once, and it stays so until it opens.
    expect(closed.slice(closed.indexOf(true))).not.toContain(false);
    expect(openAgain).not.toContain(true);
  });

  test.each(['block', 'cone'] as const)('but not for a moment around a %s', async (kind) => {
    expect((await closesOver(kind)).closed).not.toContain(true);
  });
});
