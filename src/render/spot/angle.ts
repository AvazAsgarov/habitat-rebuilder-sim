/**
 * Chooses the side from which the referee's decision can be seen. It tries many places round the spot
 * and counts what is hidden from each of them, by robots, pieces, the walls of a container or a rail.
 */
import {
  add,
  clamp,
  dot,
  length,
  normalize,
  rotate,
  scale,
  sub,
  type Vec3,
} from '../../shared/math';
import { cross } from '../../shared/transform';
import { FIELD_SIZE, WALL_HEIGHT } from '../../spec/field';
import { degrees } from '../../spec/units';
import { placeOn } from '../orbit';
import type { Evidence } from './evidence';
import type { Skins } from './skins';
import {
  BINS,
  blocks,
  distanceTo,
  FIELD,
  isCone,
  pointsOn,
  type Solid,
  type Solids,
} from './solids';
import type { Touch } from './touch';

/** Where a camera stands, seen from the spot. */
export interface Angle {
  /** 0 is towards the drivers, as in an Orbit. */
  readonly azimuth: number;
  readonly elevation: number;
}

const ROUND = 24;
const ELEVATIONS = [14, 26, 38, 50, 62, 74].map(degrees);
const ANGLES: readonly Angle[] = ELEVATIONS.flatMap((elevation) =>
  Array.from({ length: ROUND }, (_, i) => ({
    azimuth: (i / ROUND - 0.5) * 2 * Math.PI,
    elevation,
  })),
);

/** What a good place is worth. To see the spot itself counts most. */
const WORTH = {
  spot: 6,
  /** The things that touch. */
  things: 3.5,
  /** Nothing big stands close before the spot, such as a rail or another container. */
  clear: 3,
  /** Along the surfaces that touch, not straight at one of them, which would hide the other. */
  along: 2,
  /** A cone from its side looks like a cone. From its tip it is only a disc. */
  shape: 1.8,
  /** Seen as the drivers see the field: left stays left. */
  home: 0.7,
  /** Neither flat over the floor, nor from straight above. */
  usual: 1,
  /** Over the wall of the field and not through its sheets, which look a little milky. */
  clean: 1.5,
} as const;
const USUAL = degrees(36);
/** Inside a thing there is no place for a camera. */
const BLOCKED = 6;

/** Rings round a touch where both surfaces can be seen, in metres. */
const CREVICE = [0.005, 0.008, 0.012, 0.018, 0.026, 0.036, 0.05];
/** A point is in the open this far away from every surface. */
const OPEN = 0.0012;
/** And so far from the surface at the touch, to one side or the other. */
const ASIDE = [0, 0.0015, -0.0015, 0.003, -0.003, 0.006, -0.006, 0.01, -0.01];
/** So many points round a touch are enough. */
const NEAREST = 14;
/** A point on a surface is looked at from this far in front of it, in metres. */
const OFF = 0.0025;
const SAMPLES = 28;

export function bestAngle(
  { touches, pieces, bins, robots, middle, radius }: Evidence,
  solids: Solids,
  skins: Skins,
  distance: number,
): Angle {
  const all = [
    ...solids.pieces,
    ...solids.robots.flatMap(({ drivetrain, mechanism }) => [...drivetrain, ...mechanism]),
    ...BINS,
    ...FIELD,
  ].filter((solid) => length(sub(solid.middle, middle)) < distance + radius + solid.reach);
  const spots = touches.map((touch) => pointsRound(touch, bins.length > 0, all));
  const things = [
    ...pieces.map((id) => [solids.pieces[id]!]),
    ...robots.map((i) => [...solids.robots[i]!.drivetrain, ...solids.robots[i]!.mechanism]),
  ].map((thing) => fewOf(thing.flatMap(pointsOn)));

  const targets = touches.length > 0 ? touches.map(({ at }) => at) : [middle];
  const cones = pieces.flatMap((id) => {
    const { form, place } = solids.pieces[id]!;
    return isCone(form) ? [rotate(place.rotation, [0, 1, 0])] : [];
  });

  const views = ANGLES.map((angle) => {
    const { position } = placeOn({ target: middle, distance, ...angle });
    const way = normalize(sub(position, middle));
    const inWay = all.filter((solid) => isNearLine(solid, middle, way, distance, radius));
    const seen = (points: readonly Vec3[]): number =>
      points.filter((point) => isSeen(point, position, inWay)).length / Math.max(1, points.length);
    const worth =
      (skins.isFree(position) ? 0 : -BLOCKED) +
      WORTH.spot * least(spots.map(seen)) +
      WORTH.clear * least(targets.map((at) => clearness(at, position, inWay))) +
      WORTH.along * mean(touches.map(({ across }) => 1 - Math.abs(dot(across, way)))) +
      (isThroughSheet(middle, position) ? 0 : WORTH.clean) +
      WORTH.shape * mean(cones.map((axis) => 1 - Math.abs(dot(axis, way)))) +
      WORTH.home * (1 - Math.abs(angle.azimuth) / Math.PI) +
      WORTH.usual * (1 - Math.abs(angle.elevation - USUAL) / degrees(50));
    return { angle, worth, seen: mean(things.map(seen)) };
  });
  // Nobody sees a thing from all sides. What counts is how much more there is from somewhere else.
  const most = Math.max(1e-6, ...views.map(({ seen }) => seen));
  const total = ({ worth, seen }: (typeof views)[number]): number =>
    worth + (WORTH.things * seen) / most;
  return views.reduce((best, view) => (total(view) > total(best) ? view : best)).angle;
}

/** Does the line of sight go through a sheet of the wall instead of over the rail? */
function isThroughSheet(from: Vec3, to: Vec3): boolean {
  const share = Math.min(
    ...[0, 2].map((i) => (Math.sign(to[i]!) * WALL - from[i]!) / (to[i]! - from[i]!)),
  );
  return share > 0 && share < 1 && from[1] + share * (to[1] - from[1]) < WALL_HEIGHT;
}
const WALL = FIELD_SIZE / 2;

const mean = (values: readonly number[]): number =>
  values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
/** Several touches in one scene: the one that is hidden most decides, but the others count too. */
const least = (values: readonly number[]): number =>
  values.length === 0 ? 0 : (Math.min(...values) + mean(values)) / 2;

/**
 * The points nearest to a touch that are in the open, where the gap between the two things is wide.
 * A container is hollow: behind its wall it is open, too, but nobody sees the touch from there.
 */
function pointsRound({ at, across }: Touch, isAtWall: boolean, all: readonly Solid[]): Vec3[] {
  const side = normalize(cross(across, Math.abs(across[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const other = cross(across, side);
  const isOpen = (point: Vec3): boolean =>
    point[1] > OPEN && all.every((solid) => distanceTo(solid, point) > OPEN);
  const aside = isAtWall ? ASIDE.filter((far) => far >= 0) : ASIDE;
  return CREVICE.flatMap((far) =>
    Array.from({ length: 12 }, (_, i) => {
      const angle = (i / 12) * 2 * Math.PI;
      const [a, b] = [far * Math.cos(angle), far * Math.sin(angle)];
      const point = add(at, add(scale(side, a), scale(other, b)));
      return aside.map((shift) => add(point, scale(across, shift))).find(isOpen);
    }),
  )
    .filter((point) => point !== undefined)
    .slice(0, NEAREST);
}

const fewOf = (points: readonly Vec3[]): Vec3[] => {
  const step = Math.max(1, points.length / SAMPLES);
  return Array.from(
    { length: Math.min(SAMPLES, points.length) },
    (_, i) => points[Math.floor(i * step)]!,
  );
};

/** How much of the picture round a spot is free of things that stand well before it. */
function clearness(at: Vec3, eye: Vec3, inWay: readonly Solid[]): number {
  const way = normalize(sub(eye, at));
  const right = normalize(cross([0, 1, 0], way));
  const up = cross(way, right);
  const from = add(at, scale(way, BEFORE));
  const far = length(sub(eye, from));
  const free = Array.from({ length: 16 }, (_, i) => {
    const angle = (i / 8) * 2 * Math.PI;
    const wide = i < 8 ? ROOM : 2 * ROOM;
    return add(from, add(scale(right, wide * Math.cos(angle)), scale(up, wide * Math.sin(angle))));
  }).filter((point) => !inWay.some((solid) => blocks(solid, point, way, far)));
  return free.length / 16;
}
/** Metres before the spot, and round it. */
const BEFORE = 0.1;
const ROOM = 0.035;

function isSeen(point: Vec3, eye: Vec3, inWay: readonly Solid[]): boolean {
  const line = sub(eye, point);
  const far = length(line);
  const way = scale(line, 1 / far);
  const from = add(point, scale(way, OFF));
  return !inWay.some((solid) => blocks(solid, from, way, far - OFF));
}

/** Near enough to the line of sight to hide some of what lies round the middle. */
function isNearLine(
  { middle: at, reach }: Solid,
  middle: Vec3,
  way: Vec3,
  far: number,
  radius: number,
): boolean {
  const from = sub(at, middle);
  const along = clamp(dot(from, way), 0, far);
  return length(sub(from, scale(way, along))) < reach + radius;
}
