import { expect, test } from 'vitest';
import { length, sub, type Vec3 } from '../../shared/math';
import { CONTAINER, CONTAINER_SPOTS, insideHalf, PLAN, rectToWorld } from '../../spec/field';
import { BLOCK, CONE } from '../../spec/pieces';
import { borderOf, evidenceOf } from './evidence';
import { distanceTo, pointsOn } from './solids';
import { clip, LYING, piece, sceneOf } from './testing';

const [first, , third] = CONTAINER_SPOTS.map(({ position }) => position) as [Vec3, Vec3, Vec3];
const FLOOR = CONTAINER.floor + BLOCK.height / 2;
/** A block on the bottom of a container, this many metres from the wall towards the drivers. */
const blockIn = ([x, , z]: Vec3, room: number) =>
  piece('block', [x, FLOOR, z + insideHalf(CONTAINER.floor).z - BLOCK.radius - room]);
const FAR = { x: 1.2, z: 1.2, heading: 0 };

test('P-WALL: the piece, its container and the spot on the wall', () => {
  const { setup, solids } = sceneOf([blockIn(third, 0.03), blockIn(third, 0)]);
  const { pieces, bins, touches, middle } = evidenceOf(clip({ pieces: [1] }), setup, solids);
  expect({ pieces, bins }).toEqual({ pieces: [1], bins: [2] });
  expect(touches).toHaveLength(1);
  expect(touches[0]!.at[2]).toBeCloseTo(third[2] + insideHalf(CONTAINER.floor).z, 2);
  expect(middle).toEqual(touches[0]!.at);
});

test('of two penalties in one scene, only what touches in this picture gets a mark', () => {
  const { setup, solids } = sceneOf([blockIn(third, 0), blockIn(first, 0.02)]);
  const { pieces, touches } = evidenceOf(clip({ pieces: [0, 1], count: 2 }), setup, solids);
  expect(pieces).toEqual([0, 1]);
  expect(touches).toHaveLength(1);
});

test.each(['P-WALL', 'P-TREE', 'P-LOOSE'] as const)(
  '%s: every piece of several penalties is in the picture, however far apart',
  (rule) => {
    const at = [blockIn(first, 0), blockIn(third, 0.02), piece('block', [-0.3, 0.3, 1.2])];
    const { setup, solids } = sceneOf([...at, piece('block', [-0.2, 0.3, 1.2])]);
    const several = clip({ rule, pieces: [0, 1, 2, 3], count: rule === 'P-TREE' ? 2 : 4 });
    const { whole, isCounted } = evidenceOf(several, setup, solids);
    expect(isCounted).toBe(false);
    for (const { place } of solids.pieces) expect(whole).toContainEqual(place.position);
  },
);

test('P-TREE: the piece that is wrong and the one that it touches', () => {
  const blocks = [0, 2 * BLOCK.radius].map((x) => piece('block', [first[0] + x, FLOOR, first[2]]));
  const { setup, solids } = sceneOf(blocks);
  const found = evidenceOf(clip({ rule: 'P-TREE', pieces: [1, 0] }), setup, solids);
  expect(found).toMatchObject({ pieces: [1], partners: [0] });
  expect(found.touches[0]!.at[0]).toBeCloseTo(first[0] + BLOCK.radius, 3);
});

test('P-LOOSE: the spot on the floor, and none under a piece that still flies', () => {
  const { setup, solids } = sceneOf([
    piece('cone', [0.5, CONE.radius, 0.5], LYING),
    piece('cone', [0.7, 0.3, 0.5]),
  ]);
  const touches = (id: number) =>
    evidenceOf(clip({ rule: 'P-LOOSE', pieces: [id] }), setup, solids).touches;
  expect(touches(0)[0]!.at[1]).toBeLessThan(0.002);
  expect(touches(1)).toEqual([]);
});

test('P-FIELD: every piece that counts is in the picture, however far apart', () => {
  const at: Vec3[] = [
    [-1.6, 0.02, 0],
    [-0.2, 0.02, 0],
    [-1.6, 0.02, -1.4],
    // It flew over the wall and will never be on the ground of the field.
    [-1.5, 9, 0],
  ];
  const { setup, solids } = sceneOf(at.map((place) => piece('block', place)));
  const rule = clip({ rule: 'P-FIELD', pieces: [0, 1, 2, 3] });
  const { isCounted, middle, radius } = evidenceOf(rule, setup, solids);
  expect(isCounted).toBe(true);
  expect(radius).toBeLessThan(2);
  for (const place of at.slice(0, 3)) {
    expect(Math.hypot(...place.map((value, i) => value - middle[i]!))).toBeLessThan(radius);
  }
});

test('P-FIELD: pieces in opposite corners, and the first one still in the air', () => {
  const corners: Vec3[] = [
    [-1.7, 0.02, -1.7],
    [-0.05, 0.02, 1.7],
    [-0.05, 0.02, -1.7],
  ];
  const { setup, solids } = sceneOf(
    [[-1, 9, 0], ...corners].map((at) => piece('block', at as Vec3)),
  );
  const rule = clip({ rule: 'P-FIELD', pieces: [0, 1, 2, 3] });
  const { whole } = evidenceOf(rule, setup, solids);
  expect(whole).toHaveLength(corners.length);
  whole.forEach((place, i) => expect(length(sub(place, corners[i]!))).toBeLessThan(0.001));
});

test('a leader without a piece to show: the robot that leads now', () => {
  const { setup, solids } = sceneOf([], [{ x: 0.2, z: 0.5, heading: 0 }, FAR]);
  const lead = clip({ kind: 'lead', rule: null, team: 'red', at: null, pieces: [] });
  const found = evidenceOf(lead, setup, solids);
  expect(found).toMatchObject({ pieces: [], robots: [1], touches: [] });
  // The arm reaches out, so its middle is not quite that of the frame.
  expect(Math.hypot(found.middle[0] - FAR.x, found.middle[2] - FAR.z)).toBeLessThan(0.2);
});

test('P-CARRY: only the pieces are lit, and the picture knows whose hand holds them', () => {
  const { setup, solids } = sceneOf(
    [0.1, 0.13, 0.16, 0.19].map((y) => piece('block', [0.5, y, 0.5])),
    [{ x: 0.2, z: 0.5, heading: 0 }, FAR],
  );
  const rule = clip({ rule: 'P-CARRY', pieces: [2, 0, 1, 3] });
  const found = evidenceOf(rule, setup, solids);
  expect(found).toMatchObject({ pieces: [2, 0, 1, 3], isCounted: true, holder: 0, robots: [] });
  expect(found.radius).toBeLessThan(0.3);
});

test('P-CROSS: the border of the other side, and the part that is farthest beyond it', () => {
  const { setup, solids } = sceneOf([], [{ x: -0.1, z: -0.9, heading: 0 }, FAR]);
  const { robots, border, touches } = evidenceOf(clip({ rule: 'P-CROSS' }), setup, solids);
  expect(robots).toEqual([0]);
  expect(border).toEqual(borderOf('red'));
  expect(touches[0]!.at[0]).toBeGreaterThan(0.05);
});

test('P-CROSS: the ring lies on the robot, however it stands, and never on the floor beside it', () => {
  for (let heading = -3; heading <= 3; heading += 0.5) {
    const { setup, solids } = sceneOf([], [{ x: -0.1, z: -0.9, heading }, FAR]);
    const { at } = evidenceOf(clip({ rule: 'P-CROSS' }), setup, solids).touches[0]!;
    const { drivetrain } = solids.robots[0]!;
    const label = `heading ${heading}`;
    expect(Math.min(...drivetrain.map((solid) => distanceTo(solid, at))), label).toBeLessThan(0.01);
    const farthest = Math.max(...drivetrain.flatMap(pointsOn).map(([x]) => x));
    expect(at[0], label).toBeCloseTo(farthest, 2);
  }
});

test('P-CROSS at the bumper: the ring is at the wheel that stands on the wrong half', () => {
  // The front left wheel is over the line, the right one is not. The frame reaches farther.
  const line = rectToWorld(PLAN.redTape).maxX;
  const { setup, solids } = sceneOf([], [{ x: line - 0.1, z: 0, heading: Math.PI / 4 }, FAR]);
  const { touches } = evidenceOf(clip({ rule: 'P-CROSS', onBumper: true }), setup, solids);
  const { at } = touches[0]!;
  const gaps = solids.robots[0]!.wheels.map((wheel) => distanceTo(wheel, at));
  expect(Math.min(...gaps)).toBeLessThan(0.01);
  expect(at[0]).toBeGreaterThan(line);
  expect(at[1]).toBeLessThan(0.02);
});

test('P-HIT: the robot that pays comes first', () => {
  const places = [
    { x: 0, z: 0, heading: 0 },
    { x: 0.42, z: 0, heading: 0 },
  ];
  const { setup, solids } = sceneOf([], places);
  const robotsFor = (team: 'blue' | 'red') =>
    evidenceOf(clip({ rule: 'P-HIT', team }), setup, solids).robots;
  expect(robotsFor('blue')).toEqual([0, 1]);
  expect(robotsFor('red')).toEqual([1, 0]);
});

test('a tree that falls shows the robot that touches it, and nobody else', () => {
  const fall = clip({ kind: 'fall', rule: 'S-TREE', pieces: [0] });
  const beside = (x: number) =>
    sceneOf([piece('cone', [0, 0.06, 0])], [{ x, z: 0, heading: Math.PI }, FAR]);
  const near = beside(0.2);
  expect(evidenceOf(fall, near.setup, near.solids).robots).toEqual([0]);
  const far = beside(1);
  expect(evidenceOf(fall, far.setup, far.solids)).toMatchObject({ robots: [], touches: [] });
});
