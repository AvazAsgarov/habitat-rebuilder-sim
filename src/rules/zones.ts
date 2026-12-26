import { clamp, type Vec2 } from '../shared/math';
import {
  CONTAINER,
  CONTAINER_SPOTS,
  FIELD_SIZE,
  insideRect,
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

const zonesOf = (team: Team) => ({
  own: Object.values(sideOf(team)),
  free: [...Object.values(sideOf(otherTeam(team))), rectToWorld(PLAN.nursery)],
});
const ZONES = { blue: zonesOf('blue'), red: zonesOf('red') };

/**
 * How far a point is inside a team's side: the shortest way out of it to a place where the other
 * robot may be. Before it gets there the depth is negative.
 */
export const depthIn = (team: Team, point: Vec2): number =>
  nearestOf(ZONES[team].free, point) - nearestOf(ZONES[team].own, point);

/** A robot pressed against the perimeter may stick into it by a hair; it is still on the field. */
const ontoField = (value: number): number => clamp(value, -HALF, HALF);

export const holds = (rect: FloorRect, outline: readonly Vec2[]): boolean =>
  outline.every(([x, z]) => insideRect(rect, ontoField(x), ontoField(z)));

/**
 * True when a convex outline and a rectangle overlap; touching edges do not count. Two convex
 * shapes are apart exactly when one of their sides has all of the other shape on its far side.
 */
export function overlaps(outline: readonly Vec2[], rect: FloorRect): boolean {
  if (
    outline.every(([x]) => x <= rect.minX) ||
    outline.every(([x]) => x >= rect.maxX) ||
    outline.every(([, z]) => z <= rect.minZ) ||
    outline.every(([, z]) => z >= rect.maxZ)
  ) {
    return false;
  }
  const corners: readonly Vec2[] = [
    [rect.minX, rect.minZ],
    [rect.minX, rect.maxZ],
    [rect.maxX, rect.minZ],
    [rect.maxX, rect.maxZ],
  ];
  return !outline.some((from, i) => {
    const to = outline[(i + 1) % outline.length]!;
    const along = (point: Vec2): number =>
      (to[1] - from[1]) * (point[0] - from[0]) - (to[0] - from[0]) * (point[1] - from[1]);
    const own = outline.map(along);
    const others = corners.map(along);
    return Math.max(...own) <= Math.min(...others) || Math.min(...own) >= Math.max(...others);
  });
}
