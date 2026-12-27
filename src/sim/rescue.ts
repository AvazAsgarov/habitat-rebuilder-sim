/** Finds the place where a team puts its robot down again after a rescue. */
import {
  clamp,
  fromHeading,
  headingOf,
  rotate,
  type Transform,
  type Vec2,
  type Vec3,
} from '../shared/math';
import {
  BUMPER,
  CONTAINER,
  CONTAINER_SPOTS,
  FIELD_SIZE,
  insideRect,
  sideOf,
  START_POSES,
  type FloorRect,
  type Team,
} from '../spec/field';
import { apart, convexHull, inside, nearestSpot, outlineOf, shifted, shrink } from './geometry';

export const RESCUE_SECONDS = 5;

/** The two halves of a team's side, with the bumper between them. */
export type Bank = 'containers' | 'drivers';

const BUMPER_MIN_Z = BUMPER.centerZ - BUMPER.width / 2;
const BUMPER_MAX_Z = BUMPER.centerZ + BUMPER.width / 2;
const CONTAINERS_MAX_Z = CONTAINER_SPOTS[0]!.position[2] + CONTAINER.topWidth / 2;
/** Air between the robot and everything around it. */
const GAP = 0.02;
/** A team does not put its robot back next to the one that it was stuck on, if it can help it. */
const ROOM = 0.3;
/** So far it can drive straight from there, forwards or backwards. Else the next rescue would follow. */
const DRIVES_OFF = 0.3;
/** Nobody drives exactly straight, so a path needs this much air on both sides. */
const BESIDE = 0.05;
const CIRCLE = Array.from({ length: 12 }, (_, i): Vec2 => [
  Math.cos((i * Math.PI) / 6),
  Math.sin((i * Math.PI) / 6),
]);
/** Where a robot can be, up to the walls. */
const FLOOR: FloorRect = {
  minX: -FIELD_SIZE / 2,
  maxX: FIELD_SIZE / 2,
  minZ: CONTAINERS_MAX_Z,
  maxZ: FIELD_SIZE / 2,
};
/** The robot is put down from this height. */
const DROP = 0.001;

/** The bank a robot stands on, or null while any part of its drivetrain is over the bumper. */
export function bankOf(footprint: readonly Vec2[]): Bank | null {
  if (footprint.every(([, z]) => z < BUMPER_MIN_Z)) return 'containers';
  if (footprint.every(([, z]) => z > BUMPER_MAX_Z)) return 'drivers';
  return null;
}

export const nearerBank = (z: number): Bank => (z < BUMPER.centerZ ? 'containers' : 'drivers');

/** The part of a team's own side where a rescued robot may stand. */
export function rescueArea(team: Team, bank: Bank): FloorRect {
  const { planting, lane } = sideOf(team);
  return bank === 'drivers' ? lane : { ...planting, minZ: CONTAINERS_MAX_Z, maxZ: BUMPER_MIN_Z };
}

const TURNS = [0, 1, -1, 2, -2, 3, -3, 4].map((eighths) => (eighths * Math.PI) / 4);

export function findRescuePlace(request: {
  readonly team: Team;
  /** The bank the robot came from: a rescue is not a ride over the bumper. */
  readonly bank: Bank;
  readonly now: Transform;
  /** Outer points of the robot and of what it holds, in the robot frame. */
  readonly points: readonly Vec3[];
  /** Outlines of loose pieces and of the other robots. */
  readonly pieces: readonly (readonly Vec2[])[];
  readonly robots: readonly (readonly Vec2[])[];
}): Transform {
  const { team, bank, now, points, robots } = request;
  const area = shrink(rescueArea(team, bank), GAP);
  const pieces = request.pieces.filter((piece) => !apart(piece, outlineOf(area), GAP));
  const from: Vec2 = [
    clamp(now.position[0], area.minX, area.maxX),
    clamp(now.position[2], area.minZ, area.maxZ),
  ];
  const farthest = Math.hypot(area.maxX - area.minX, area.maxZ - area.minZ);
  const height = DROP - Math.min(0, ...points.map((point) => point[1]));
  const radius = GAP + Math.max(...points.map(([x, , z]) => Math.hypot(x, z)));
  const canTurn = ({ x, z }: Placed): boolean => {
    const circle = CIRCLE.map(([dx, dz]): Vec2 => [x + radius * dx, z + radius * dz]);
    return inside(FLOOR, circle) && robots.every((other) => apart(circle, other));
  };
  const canDrive = ({ outline, heading }: Placed): boolean =>
    [DRIVES_OFF, -DRIVES_OFF].some((way) => {
      const there = shifted(outline, way * Math.cos(heading), -way * Math.sin(heading));
      const path = convexHull([...outline, ...there]);
      return inside(FLOOR, there) && robots.every((other) => apart(path, other, BESIDE));
    });
  // When there is no room, a robot can be put down on pieces, but never on another robot.
  for (const { avoid, room, isGood } of [
    { avoid: pieces, room: ROOM, isGood: canDrive },
    { avoid: pieces, room: GAP, isGood: canTurn },
    { avoid: pieces, room: GAP, isGood: canDrive },
    { avoid: pieces, room: GAP, isGood: () => true },
    { avoid: [], room: GAP, isGood: () => true },
  ]) {
    for (const turn of TURNS) {
      const heading = headingOf(now.rotation) + turn;
      const rotation = fromHeading(heading);
      const outline = convexHull(
        points.map((point): Vec2 => {
          const [x, , z] = rotate(rotation, point);
          return [x, z];
        }),
      );
      const middles = middlesIn(area, outline);
      const isFree = ([x, z]: Vec2): boolean => {
        if (!insideRect(middles, x, z)) return false;
        const placed = shifted(outline, x, z);
        return (
          robots.every((other) => apart(placed, other, room)) &&
          avoid.every((other) => apart(placed, other, GAP)) &&
          isGood({ x, z, heading, outline: placed })
        );
      };
      const spot = nearestSpot(from, isFree, farthest);
      if (spot) return { position: [spot[0], height, spot[1]], rotation };
    }
  }
  const start = START_POSES[team];
  return { position: [start.x, height, start.z], rotation: fromHeading(start.heading) };
}

interface Placed {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  readonly outline: readonly Vec2[];
}

/** Where the middle of a robot may be, so that all of its outline is in the area. */
function middlesIn(area: FloorRect, outline: readonly Vec2[]): FloorRect {
  const [x, z] = [outline.map((point) => point[0]), outline.map((point) => point[1])];
  return {
    minX: area.minX - Math.min(...x),
    maxX: area.maxX - Math.max(...x),
    minZ: area.minZ - Math.min(...z),
    maxZ: area.maxZ - Math.max(...z),
  };
}
