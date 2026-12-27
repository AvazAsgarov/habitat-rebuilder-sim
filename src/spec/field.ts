/**
 * Field geometry. Sources and reasoning: docs/competition/field.md.
 *
 * Plan coordinates (inches): origin at the left end of the container wall, x to the right, y from
 * the container wall towards the drivers. World coordinates (metres): origin at the centre of the
 * field on top of the mat, x to the right, y up, z towards the drivers.
 */
import type { Vec2, Vec3 } from '../shared/math';
import { inches } from './units';

export type Team = 'blue' | 'red';
export const TEAMS: readonly Team[] = ['blue', 'red'];
export const otherTeam = (team: Team): Team => (team === 'blue' ? 'red' : 'blue');

/** A rectangle on the floor in plan inches. */
export interface PlanRect {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

/** A rectangle on the floor in world metres. */
export interface FloorRect {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export const FIELD_SIZE_IN = 141;
export const FIELD_SIZE = inches(FIELD_SIZE_IN);
export const MAT_THICKNESS = inches(0.5);
/** Height of the perimeter above the top of the mat (12.3 in kit, standing on the floor). */
export const WALL_HEIGHT = inches(12.3) - MAT_THICKNESS;
/** The maker names only the outside of the kit: 143.3 in. */
export const WALL_THICKNESS = inches((143.3 - FIELD_SIZE_IN) / 2);
export const TAPE_WIDTH = inches(3);
export const MAT_TILE = 0.594;

/** Plan inches to world metres. */
export const toWorld = (xIn: number, yIn: number): Vec2 => [
  inches(xIn - FIELD_SIZE_IN / 2),
  inches(yIn - FIELD_SIZE_IN / 2),
];

const middle = (from: number, to: number): number => (from + to) / 2;

export function rectToWorld(rect: PlanRect): FloorRect {
  const [minX, minZ] = toWorld(rect.x0, rect.y0);
  const [maxX, maxZ] = toWorld(rect.x1, rect.y1);
  return { minX, maxX, minZ, maxZ };
}

export const insideRect = (rect: FloorRect, x: number, z: number): boolean =>
  x >= rect.minX && x <= rect.maxX && z >= rect.minZ && z <= rect.maxZ;

/** Named areas of the official plan. */
export const PLAN = {
  bluePlanting: { x0: 0, x1: 67.5, y0: 0, y1: 71 },
  blueTape: { x0: 67.5, x1: 70.5, y0: 0, y1: 71 },
  redTape: { x0: 70.5, x1: 73.5, y0: 0, y1: 71 },
  redPlanting: { x0: 73.5, x1: 141, y0: 0, y1: 71 },
  bumper: { x0: 0, x1: 141, y0: 71, y1: 81 },
  nursery: { x0: 40.5, x1: 100.5, y0: 81, y1: 141 },
  bluePlot: { x0: 0, x1: 24, y0: 117, y1: 141 },
  redPlot: { x0: 117, x1: 141, y0: 117, y1: 141 },
} as const satisfies Record<string, PlanRect>;

/** What belongs to a team, from the containers to the drivers. */
interface Side {
  readonly planting: FloorRect;
  /** Its half of the Rocky Terrain. */
  readonly bumper: FloorRect;
  readonly lane: FloorRect;
}

/**
 * Whose side is it? Reading 15 in docs/competition/rule-interpretations.md: the field is split at
 * the line between the two border tapes; the Shared Nursery belongs to nobody.
 */
type Across = Pick<PlanRect, 'x0' | 'x1'>;
const sideWith = (half: Across, lane: Across): Side => ({
  planting: rectToWorld({ ...half, y0: 0, y1: PLAN.bumper.y0 }),
  bumper: rectToWorld({ ...half, y0: PLAN.bumper.y0, y1: PLAN.bumper.y1 }),
  lane: rectToWorld({ ...lane, y0: PLAN.bumper.y1, y1: FIELD_SIZE_IN }),
});
const BORDER = PLAN.blueTape.x1;
const SIDES: Record<Team, Side> = {
  blue: sideWith({ x0: 0, x1: BORDER }, { x0: 0, x1: PLAN.nursery.x0 }),
  red: sideWith({ x0: BORDER, x1: FIELD_SIZE_IN }, { x0: PLAN.nursery.x1, x1: FIELD_SIZE_IN }),
};
export const sideOf = (team: Team): Side => SIDES[team];

/** The direction from the middle of the field to the side of a team, along x. */
export const outwards = (team: Team): 1 | -1 => (team === 'blue' ? -1 : 1);

export const NURSERY = rectToWorld(PLAN.nursery);

/** The team whose side a point on the floor belongs to, or null inside the Shared Nursery. */
export function ownerOf(x: number, z: number): Team | null {
  if (z > NURSERY.minZ && x > NURSERY.minX && x < NURSERY.maxX) return null;
  return x < 0 ? 'blue' : 'red';
}

/** Rocky Terrain: the measured profile of the cable protector, see docs/competition/materials.md. */
export const BUMPER = {
  width: 0.245,
  height: 0.05,
  flatTop: 0.114,
  toeHeight: 0.013,
  /** Length of one rubber segment; the seams are visible. */
  segment: 1.01,
  /** In the middle of its strip in the plan. */
  centerZ: toWorld(0, middle(PLAN.bumper.y0, PLAN.bumper.y1))[1],
} as const;

/** Where a piece is that has come all the way over it: on the side of the containers. */
export const isBeyondBumper = (z: number): boolean => z < BUMPER.centerZ - BUMPER.width;

/** Cross-section of the bumper as (distance from its centre line, height), going round once. */
export const BUMPER_PROFILE: readonly (readonly [offset: number, height: number])[] = [
  [-BUMPER.width / 2, 0],
  [-BUMPER.width / 2, BUMPER.toeHeight],
  [-BUMPER.flatTop / 2, BUMPER.height],
  [BUMPER.flatTop / 2, BUMPER.height],
  [BUMPER.width / 2, BUMPER.toeHeight],
  [BUMPER.width / 2, 0],
];

/** Length and width of a container in inches: outside at the top, inside at the bottom. */
const BIN = { top: [11.5, 7.6], bottom: [9.5, 5.6] } as const;

/** One planting container (a tapered plastic bin, open at the top). */
export const CONTAINER = {
  topLength: inches(BIN.top[0]),
  topWidth: inches(BIN.top[1]),
  bottomLength: inches(BIN.bottom[0]),
  bottomWidth: inches(BIN.bottom[1]),
  /** Height of the rim above the mat. */
  height: inches(4.9),
  wall: 0.0012,
  /** Thickness of the bottom. */
  floor: 0.003,
  rim: 0.008,
  cornerRadius: 0.025,
} as const;

/**
 * Half the length and half the width of the space inside a container, at a height above the mat. The
 * walls lean outwards.
 */
export function insideHalf(height: number): { readonly x: number; readonly z: number } {
  const share = height / CONTAINER.height;
  const between = (bottom: number, top: number): number => (bottom + (top - bottom) * share) / 2;
  return {
    x: between(CONTAINER.bottomLength, CONTAINER.topLength - 2 * CONTAINER.wall),
    z: between(CONTAINER.bottomWidth, CONTAINER.topWidth - 2 * CONTAINER.wall),
  };
}

export const CONTAINERS_PER_TEAM = 4;

export interface ContainerSpot {
  readonly team: Team;
  /** 0 to 3, from left to right as the drivers see it. */
  readonly index: number;
  /** Centre of the container's bottom on the mat. The long side runs along x. */
  readonly position: Vec3;
}

export const CONTAINER_SPOTS: readonly ContainerSpot[] = TEAMS.flatMap((team) => {
  const { x0, x1 } = PLAN[`${team}Planting`];
  const [long] = BIN.bottom;
  /** The bottoms are spread evenly, with the same room between them and at both ends. */
  const gap = (x1 - x0 - CONTAINERS_PER_TEAM * long) / (CONTAINERS_PER_TEAM + 1);
  return Array.from({ length: CONTAINERS_PER_TEAM }, (_, index) => {
    const xIn = x0 + gap + long / 2 + index * (long + gap);
    // The rim touches the wall; two millimetres keep the plastic from overlapping it.
    const [x, z] = toWorld(xIn, BIN.top[1] / 2);
    return { team, index, position: [x, 0, z + 0.002] as Vec3 };
  });
});

export interface StartPose {
  readonly x: number;
  readonly z: number;
  /** See headingOf in shared/math.ts: a quarter turn looks at the containers. */
  readonly heading: number;
}

/** Centre of each Starting Plot, looking at the containers. */
export const START_POSES: Record<Team, StartPose> = {
  blue: middleOf(PLAN.bluePlot),
  red: middleOf(PLAN.redPlot),
};

function middleOf({ x0, x1, y0, y1 }: PlanRect): StartPose {
  const [x, z] = toWorld(middle(x0, x1), middle(y0, y1));
  return { x, z, heading: Math.PI / 2 };
}

/**
 * What a robot looks at when the match starts. The rules allow any direction. These two are worth
 * something: the other two look at a wall, away from everything that a robot needs.
 */
export type Facing = 'containers' | 'nursery';
export const FACINGS: readonly Facing[] = ['containers', 'nursery'];

export const startPose = (team: Team, facing: Facing = 'containers'): StartPose =>
  facing === 'containers'
    ? START_POSES[team]
    : { ...START_POSES[team], heading: team === 'blue' ? 0 : Math.PI };
