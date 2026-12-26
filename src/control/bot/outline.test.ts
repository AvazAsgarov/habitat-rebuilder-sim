import { expect, test } from 'vitest';
import { getRobot, ROBOTS } from '../../robots';
import type { Vec2 } from '../../shared/math';
import { Pilot } from '../../sim/testing';
import { PhysicsWorld } from '../../sim/world';
import { DEFAULTS } from '../autopilot/options';
import { Player } from '../autopilot/player';
import {
  cornersOf,
  gapBetween,
  outlineOf,
  placed,
  swept,
  turned,
  type Corners,
  type Outline,
} from './outline';

const box = (front: number, back: number, side: number): Corners => [
  [back, side],
  [back, -side],
  [front, -side],
  [front, side],
];
const FRONT = 0.2;
const at = (x: number, z: number, heading = 0): Outline =>
  placed(box(FRONT, -0.1, 0.1), { x, z, heading });

test('measures the air between two robots', () => {
  expect(gapBetween(at(0, 0), at(1, 0))).toBeCloseTo(0.7);
  expect(gapBetween(at(0, 0), at(0, 0.5))).toBeCloseTo(0.3);
  // The front corners are 0.2 to the right and 0.3 ahead of each other.
  expect(gapBetween(at(0, 0), at(0.6, -0.4))).toBeCloseTo(Math.hypot(0.3, 0.2));
});

test('robots that overlap have no gap, even when no corner is inside the other one', () => {
  expect(gapBetween(at(0, 0), at(0.1, 0.05))).toBe(0);
  const long = placed(box(1, -1, 0.02), { x: 0, z: 0, heading: 0 });
  expect(gapBetween(long, turned(long, [0, 0], Math.PI / 2))).toBe(0);
});

test('turning to the left takes the front from the right side to the containers', () => {
  const quarter = turned(at(0, 0), [0, 0], Math.PI / 2);
  const same = at(0, 0, Math.PI / 2);
  quarter.forEach(([x, z]: Vec2, i) => {
    expect(x).toBeCloseTo(same[i]![0]);
    expect(z).toBeCloseTo(same[i]![1]);
  });
  expect(Math.min(...quarter.map(([, z]) => z))).toBeCloseTo(-FRONT);
});

test('a straight way covers everything between its two ends', () => {
  const [start, end] = [
    { x: 0, z: 0, heading: 0 },
    { x: 0.5, z: 0, heading: 0 },
  ];
  const reach = (corners: Corners, place: typeof start): number[] =>
    placed(corners, place).map(([x]) => x);
  const corners = box(FRONT, -0.1, 0.1);
  const forwards = reach(swept(corners, 0.5), start);
  expect(Math.min(...forwards)).toBeCloseTo(Math.min(...reach(corners, start)));
  expect(Math.max(...forwards)).toBeCloseTo(Math.max(...reach(corners, end)));
  const backwards = reach(swept(corners, -0.5), end);
  expect(Math.min(...backwards)).toBeCloseTo(Math.min(...reach(corners, start)));
  expect(Math.max(...backwards)).toBeCloseTo(Math.max(...reach(corners, end)));
});

test.each(ROBOTS)('plans with the size that a $name really has', async ({ id }) => {
  const pose = { x: 1.2, z: 0.8, heading: 0 };
  const world = await PhysicsWorld.create({
    pieces: [],
    robots: [{ team: 'red', robotId: id, pose }],
  });
  new Pilot(world, 'red').goTo('carry');
  const player = new Player(getRobot(id), 'red', DEFAULTS);
  player.see(world.observe());
  const reach = (outline: Outline): number[] =>
    [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
      const angle = (i * Math.PI) / 4;
      return Math.max(...outline.map(([x, z]) => x * Math.cos(angle) + z * Math.sin(angle)));
    });
  const real = reach(outlineOf(player.own));
  reach(placed(cornersOf(player.shape), player.stand)).forEach((far, i) =>
    expect(Math.abs(far - real[i]!), `side ${i}`).toBeLessThan(0.015),
  );
  world.dispose();
});
