/** The floor as the rules see it: whose side a point is on, and what is closed to whom. */
import { clamp, type Vec2 } from '../shared/math';
import {
  CONTAINER,
  CONTAINER_SPOTS,
  FIELD_SIZE,
  insideRect,
  NURSERY,
  otherTeam,
  ownerOf,
  PLAN,
  rectToWorld,
  sideOf,
  type FloorRect,
  type Team,
} from '../spec/field';

const OPENINGS: readonly FloorRect[] = CONTAINER_SPOTS.map(({ position: [x, , z] }) => ({
  minX: x - CONTAINER.topLength / 2,
  maxX: x + CONTAINER.topLength / 2,
  minZ: z - CONTAINER.topWidth / 2,
  maxZ: z + CONTAINER.topWidth / 2,
}));

/** The container whose opening lies over this point, as a position in CONTAINER_SPOTS, or -1. */
export const containerAt = (x: number, z: number): number =>
  OPENINGS.findIndex((opening) => insideRect(opening, x, z));

const HALF = FIELD_SIZE / 2;

/** The team whose side this point is on; null in the nursery and outside the field. */
export const sideAt = (x: number, z: number): Team | null =>
  Math.abs(x) > HALF || Math.abs(z) > HALF ? null : ownerOf(x, z);

export const grow = (rect: FloorRect, by: number): FloorRect => ({
  minX: rect.minX - by,
  maxX: rect.maxX + by,
  minZ: rect.minZ - by,
  maxZ: rect.maxZ + by,
});

const distanceTo = ({ minX, maxX, minZ, maxZ }: FloorRect, [x, z]: Vec2): number =>
  Math.hypot(Math.max(minX - x, 0, x - maxX), Math.max(minZ - z, 0, z - maxZ));

const nearestOf = (rects: readonly FloorRect[], point: Vec2): number =>
  Math.min(...rects.map((rect) => distanceTo(rect, point)));

/**
 * What is closed to the robot of the other team. It may touch both border tapes, so this begins behind
 * the tape of the team. The same line goes straight on over the bumper, where no tape lies.
 */
function closedOf(team: Team) {
  const planting = rectToWorld(team === 'blue' ? PLAN.bluePlanting : PLAN.redPlanting);
  const { bumper, lane } = sideOf(team);
  return { planting, bumper: { ...bumper, minX: planting.minX, maxX: planting.maxX }, lane };
}
export const CLOSED = { blue: closedOf('blue'), red: closedOf('red') } as const;

function zonesOf(team: Team) {
  const tape = rectToWorld(team === 'blue' ? PLAN.blueTape : PLAN.redTape);
  const border = { ...tape, maxZ: CLOSED[team].bumper.maxZ };
  return {
    closed: Object.values(CLOSED[team]),
    free: [...Object.values(sideOf(otherTeam(team))), NURSERY, border],
  };
}
const ZONES = { blue: zonesOf('blue'), red: zonesOf('red') };

/**
 * How far a point is inside the part of a team's side that is closed to the other robot: the shortest
 * way out of it. Before it gets there the depth is negative.
 */
export const depthIn = (team: Team, point: Vec2): number =>
  nearestOf(ZONES[team].free, point) - nearestOf(ZONES[team].closed, point);

/** A robot pressed against the perimeter may stick into it by a hair; it is still on the field. */
const ontoField = (value: number): number => clamp(value, -HALF, HALF);

export const holds = (rect: FloorRect, outline: readonly Vec2[]): boolean =>
  outline.every(([x, z]) => insideRect(rect, ontoField(x), ontoField(z)));

const cornersOf = ({ minX, maxX, minZ, maxZ }: FloorRect): readonly Vec2[] => [
  [minX, minZ],
  [minX, maxZ],
  [maxX, maxZ],
  [maxX, minZ],
];

/** True when a convex outline and a rectangle overlap; touching edges do not count. */
export const overlaps = (outline: readonly Vec2[], rect: FloorRect): boolean =>
  reaches(outline, rect) && gapBetween(outline, cornersOf(rect)) < 0;

/** Is it far away? That is quickly said, and mostly the answer: all of it lies beyond one side. */
const reaches = (outline: readonly Vec2[], { minX, maxX, minZ, maxZ }: FloorRect): boolean =>
  outline.some(([x]) => x > minX) &&
  outline.some(([x]) => x < maxX) &&
  outline.some(([, z]) => z > minZ) &&
  outline.some(([, z]) => z < maxZ);

/**
 * How far two convex outlines are apart, in metres. Negative: they overlap. From corner to corner the
 * real way is a little longer, because this looks along the sides. One of them may be a single point.
 */
export const gapBetween = (one: readonly Vec2[], other: readonly Vec2[]): number =>
  Math.max(gapBeyond(one, other), gapBeyond(other, one));

/** The most that one side of the outline has between itself and everything of the other one. */
function gapBeyond(outline: readonly Vec2[], other: readonly Vec2[]): number {
  let most = -Infinity;
  for (const [i, [x, z]] of outline.entries()) {
    const [nextX, nextZ] = outline[(i + 1) % outline.length]!;
    const long = Math.hypot(nextX - x, nextZ - z);
    if (long === 0) continue;
    const beyond = ([px, pz]: Vec2): number =>
      ((nextZ - z) * (px - x) - (nextX - x) * (pz - z)) / long;
    const own = outline.map(beyond);
    const others = other.map(beyond);
    most = Math.max(
      most,
      Math.min(...others) - Math.max(...own),
      Math.min(...own) - Math.max(...others),
    );
  }
  return most;
}
