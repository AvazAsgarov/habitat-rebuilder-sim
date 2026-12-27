import { describe, expect, it } from 'vitest';
import { IdleScene, IDLE_ROOM, IDLE_SPOTS } from './idle';
import { LOOP_SECONDS } from './showcase';
import { robotCorners } from './testing';
import { ROBOTS } from '../robots/index';
import type { Quat, Vec3 } from '../shared/math';
import { apply } from '../shared/transform';
import type { SceneFrame } from '../sim/types';
import { FIELD_SIZE, TEAMS } from '../spec/field';
import { BLOCK_COUNT, CONE_COUNT, pieceHeight, pieceRadius } from '../spec/pieces';

const robots = ROBOTS.map((robot) => [robot.id, robot] as const);
const pieceAt = ({ pieces }: SceneFrame, i: number): number[] => [
  ...pieces.slice(i * 7, i * 7 + 3),
];
const STEP = 1 / 60;

describe('scene behind the menu', () => {
  it.each(robots)('has all pieces of a match around %s, none inside another', (id) => {
    const { setup } = new IdleScene(id);
    const frame = new IdleScene(id).frame(0);
    const count = (kind: string): number =>
      setup.pieces.filter((piece) => piece.kind === kind).length;
    expect([count('block'), count('cone')]).toEqual([BLOCK_COUNT, CONE_COUNT]);
    expect(frame.pieces.length).toBe(setup.pieces.length * 7);
    setup.pieces.forEach(({ kind }, i) => {
      const [x, y, z] = pieceAt(frame, i) as [number, number, number];
      expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThan(FIELD_SIZE / 2);
      expect(y).toBeGreaterThanOrEqual(pieceHeight(kind) / 2 - 1e-6);
      setup.pieces.slice(i + 1).forEach(({ kind: other }, k) => {
        const [ox, oy, oz] = pieceAt(frame, i + 1 + k) as [number, number, number];
        if (Math.abs(oy - y) > (pieceHeight(kind) + pieceHeight(other)) / 2 - 1e-6) return;
        expect(Math.hypot(ox - x, oz - z)).toBeGreaterThan(pieceRadius(kind) + pieceRadius(other));
      });
    });
  });

  it('keeps the same kinds in the same order for every robot, so the pieces can stay', () => {
    const kinds = ROBOTS.map(({ id }) => new IdleScene(id).setup.pieces.map(({ kind }) => kind));
    for (const list of kinds) expect(list).toEqual(kinds[0]);
  });

  it.each(robots)('moves %s and its load without a jump, also from round to round', (id) => {
    const scene = new IdleScene(id);
    let before = scene.frame(0);
    for (let t = STEP; t < 2 * LOOP_SECONDS; t += STEP) {
      const now = scene.frame(t);
      for (const [a, b] of [
        [before.pieces, now.pieces],
        [before.robots[0]!, now.robots[0]!],
      ] as const) {
        for (let o = 0; o < a.length; o += 7) {
          const moved = Math.hypot(b[o]! - a[o]!, b[o + 1]! - a[o + 1]!, b[o + 2]! - a[o + 2]!);
          // 0.6 m/s: a piece that slides out of the tube falls that fast.
          expect(moved).toBeLessThan(0.01);
        }
      }
      before = now;
    }
  });

  it.each(robots)('lets %s carry its load and set it down on the floor', (id, robot) => {
    const scene = new IdleScene(id);
    const kinds = scene.setup.pieces.map(({ kind }) => kind);
    const moved = (seconds: number): number[] => {
      const before = scene.frame(0);
      const now = scene.frame(seconds);
      return kinds.flatMap((_, i) => (pieceAt(now, i)[1] === pieceAt(before, i)[1] ? [] : [i]));
    };
    // 10 seconds after the start the hand is up again and empty.
    const load = moved(10);
    expect(load.length).toBeGreaterThan(0);
    const lowest = (frame: SceneFrame): number =>
      Math.min(...load.map((i) => pieceAt(frame, i)[1]! - pieceHeight(kinds[i]!) / 2));
    expect(lowest(scene.frame(10))).toBeCloseTo(0, 5);

    const carrying = scene.frame(0);
    const o = robot.parts.findIndex(({ id: part }) => part === robot.gripper.part) * 7;
    const [px, py, pz, ...turn] = carrying.robots[0]!.slice(o, o + 7);
    const hand = { position: [px!, py!, pz!] as Vec3, rotation: turn as unknown as Quat };
    const tool = apply(hand, robot.gripper.toolPoint);
    for (const i of load) {
      const [x, , z] = pieceAt(carrying, i);
      expect(Math.hypot(x! - tool[0], z! - tool[2])).toBeLessThan(0.001);
    }
    // Between the pads, or on top of the closed rollers.
    expect(Math.abs(lowest(carrying) - tool[1])).toBeLessThan(0.045);
  });

  it.each(TEAMS)('leaves the floor around a %s robot empty', (team) => {
    const spot = IDLE_SPOTS[team];
    for (const { kind, position } of new IdleScene(ROBOTS[0]!.id, team).setup.pieces) {
      const distance = Math.hypot(position[0] - spot.x, position[2] - spot.z);
      expect(distance).toBeGreaterThan(IDLE_ROOM + pieceRadius(kind));
    }
  });

  it.each(TEAMS.flatMap((team) => robots.map(([id, robot]) => [team, id, robot] as const)))(
    'keeps %s %s above the floor and inside that room, with its wheels on its own side',
    (team, id, robot) => {
      const scene = new IdleScene(id, team);
      const spot = IDLE_SPOTS[team];
      expect(Math.sign(spot.x)).toBe(team === 'blue' ? -1 : 1);
      for (let t = 0; t < LOOP_SECONDS; t += 0.1) {
        for (const [x, y, z] of robotCorners(robot, scene.frame(t).robots[0]!)) {
          expect(Math.hypot(x - spot.x, z - spot.z)).toBeLessThan(IDLE_ROOM);
          expect(y).toBeGreaterThan(-0.001);
        }
      }
    },
  );
});
