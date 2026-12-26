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
  sideOf,
  START_POSES,
  type FloorRect,
  type Team,
} from '../spec/field';
import { apart, convexHull, inside, nearestSpot, shifted, shrink } from './geometry';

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
  const { team, bank, now, points, pieces, robots } = request;
  const area = shrink(rescueArea(team, bank), GAP);
  const from: Vec2 = [
    clamp(now.position[0], area.minX, area.maxX),
    clamp(now.position[2], area.minZ, area.maxZ),
  ];
  const height = DROP - Math.min(0, ...points.map((point) => point[1]));
  // When there is no room, a robot can be put down on pieces, but never on another robot.
  for (const { avoid, room } of [
    { avoid: pieces, room: ROOM },
    { avoid: pieces, room: GAP },
    { avoid: [], room: GAP },
  ]) {
    for (const turn of TURNS) {
      const rotation = fromHeading(headingOf(now.rotation) + turn);
      const outline = convexHull(
        points.map((point): Vec2 => {
          const [x, , z] = rotate(rotation, point);
          return [x, z];
        }),
      );
      const spot = nearestSpot(from, ([x, z]) => {
        const placed = shifted(outline, x, z);
        return (
          inside(area, placed) &&
          avoid.every((other) => apart(placed, other, GAP)) &&
          robots.every((other) => apart(placed, other, room))
        );
      });
      if (spot) return { position: [spot[0], height, spot[1]], rotation };
    }
  }
  const start = START_POSES[team];
  return { position: [start.x, height, start.z], rotation: fromHeading(start.heading) };
}
