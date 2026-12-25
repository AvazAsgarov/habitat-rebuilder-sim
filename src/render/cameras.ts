/** Where the camera stands. Pure numbers, so that the limits can be tested without a screen. */
import { clamp, type Vec3 } from '../shared/math';
import type { CameraMode } from '../progress/types';
import {
  CONTAINER,
  CONTAINER_SPOTS,
  FIELD_SIZE,
  MAT_THICKNESS,
  START_POSES,
  WALL_HEIGHT,
  WALL_THICKNESS,
  type Team,
} from '../spec/field';
import { degrees } from '../spec/units';
import { Follow, mix, smoothstep } from './follow';
import { IDLE_SPOT } from './idle';
import type { Covered, Edges } from './types';

export type Point = [x: number, y: number, z: number];

export interface CameraPose {
  position: Point;
  /** What the camera looks at, at its true distance. */
  target: Point;
  /** Vertical field of view in radians. */
  fov: number;
  up: Vec3;
  /** Moves the picture to the right and up, in halves of its width and height. */
  shift: readonly [right: number, up: number];
}

export interface Subject {
  readonly team: Team;
  readonly robot: Vec3;
  readonly heading: number;
  readonly tool: Vec3;
  /** Width divided by height of the picture. */
  readonly aspect: number;
  /** What the match display hides of it. */
  readonly covered: Edges;
}

export interface Rig {
  /** `dt` in seconds. The first picture is already at its goal. */
  update(subject: Subject, dt: number): CameraPose;
}

const UP: Vec3 = [0, 1, 0];
const CENTRED = [0, 0] as const;
const WALL = FIELD_SIZE / 2;
/** The camera stays this far above the rail wherever it is not inside the field. */
export const RAIL_CLEARANCE = 0.14;

/** Lifts a camera that hangs over or behind the wall, so that the rail never blocks the view. */
export function clearWalls(position: Point): Point {
  const beyond = Math.max(Math.abs(position[0]), Math.abs(position[2])) - (WALL - 0.12);
  if (beyond <= 0) return position;
  const lowest = WALL_HEIGHT + RAIL_CLEARANCE;
  const lift = 0.85 * Math.min(beyond, 0.6);
  return [position[0], Math.max(position[1] + lift, lowest), position[2]];
}

/** The score at the top and the keys at the bottom, until the match display has measured itself. */
export const USUAL_EDGES: Edges = { top: 0.13, bottom: 0.13, left: 0, right: 0 };
/** Everything that matters keeps this share of the picture away from the display. */
const MARGIN = 0.02;

/**
 * Tilt and field of view for a picture that shows everything between two directions, given as
 * angles above the horizon, in the part that the display leaves free.
 */
function fitBetween(
  low: number,
  high: number,
  least: number,
  most: number,
  { top, bottom }: Edges,
): [number, number] {
  // As shares of half the picture, above and below its middle.
  const above = 1 - 2 * (top + MARGIN);
  const below = 1 - 2 * (bottom + MARGIN);
  const spanOf = (fov: number): number =>
    Math.atan(above * Math.tan(fov / 2)) + Math.atan(below * Math.tan(fov / 2));
  let [small, large] = [least, most];
  for (let i = 0; i < 12; i++) {
    const fov = (small + large) / 2;
    if (spanOf(fov) < high - low) small = fov;
    else large = fov;
  }
  const lowest = high - Math.atan(above * Math.tan(large / 2));
  const highest = low + Math.atan(below * Math.tan(large / 2));
  // The way ahead lies in front of the containers, not behind them: keep them in the upper half.
  // When there is no room for everything, the robot comes first.
  return [Math.min(mix(lowest, highest, 0.14), highest), large];
}

/** The lowest place for a camera that the player moves: above the mat, and above the rail near it. */
function lowestAt([x, , z]: Point): number {
  const inside = WALL - Math.max(Math.abs(x), Math.abs(z));
  return 0.03 + (WALL_HEIGHT + RAIL_CLEARANCE) * (1 - smoothstep(0.1, 0.4, inside));
}

/** How far a camera is below its lowest place. */
export const depthOf = (position: Point): number => Math.max(0, lowestAt(position) - position[1]);

/** `spare` lets it stay that much lower, for a camera that comes from down there. */
export const liftOver = (position: Point, spare = 0): Point => [
  position[0],
  position[1] + Math.max(0, depthOf(position) - spare),
  position[2],
];

/** The driver's own eyes: outside the wall, behind the Starting Plot. */
class DriverRig implements Rig {
  private readonly yaw = new Follow(0.7);
  private readonly pitch = new Follow(0.7);
  private readonly fov = new Follow(0.9);

  update({ team, robot, tool, aspect, covered }: Subject, dt: number): CameraPose {
    const eye = driverEye(team);
    // Everything that should stay in the picture: the robot, its claw and the team's containers.
    const spots = CONTAINER_SPOTS.filter((spot) => spot.team === team);
    const first = spots[0]!.position;
    const last = spots[spots.length - 1]!.position;
    const margin = CONTAINER.topLength / 2;
    const points: Vec3[] = [
      [robot[0] - ROBOT_REACH, 0, robot[2] + ROBOT_REACH],
      [robot[0] + ROBOT_REACH, 0, robot[2] + ROBOT_REACH],
      [tool[0], tool[1] + 0.12, tool[2]],
      [first[0] - margin, 0.1, first[2]],
      [last[0] + margin, 0.1, last[2]],
    ];
    const wayTo = ([x, y, z]: Vec3) => ({
      yaw: Math.atan2(x - eye[0], eye[2] - z),
      far: Math.hypot(x - eye[0], z - eye[2]),
      up: y - eye[1],
    });
    const ways = points.map(wayTo);
    // The trees of both teams only need room below the score, not at the sides.
    const trees = CONTAINER_SPOTS.map(({ position: [x, , z] }) => wayTo([x, TREE_TOP, z]));
    const yaws = ways.map((way) => way.yaw);
    const [yaw0, yaw1] = [Math.min(...yaws), Math.max(...yaws)];
    const edge = degrees(5);
    const wide = 2 * Math.atan(Math.tan((yaw1 - yaw0) / 2 + edge) / aspect);
    const least = clamp(wide, degrees(27), degrees(58));
    const middle = (yaw0 + yaw1) / 2;
    const inwards = Math.atan2(-eye[0], eye[2]) - middle;
    let [aim, tilt, view] = [middle, 0, least];
    // How high something appears depends on how far it is to the side, and the other way round.
    for (let i = 0; i < 3; i++) {
      const pitches = [...ways, ...trees].map(({ yaw, far, up }) =>
        Math.atan2(up, far * Math.cos(yaw - aim)),
      );
      [tilt, view] = fitBetween(
        Math.min(...pitches),
        Math.max(...pitches),
        least,
        degrees(65),
        covered,
      );
      // Turned to the middle of the field as far as that keeps everything in the picture.
      const room = Math.atan(Math.tan(view / 2) * aspect) - (yaw1 - yaw0) / 2 - edge;
      aim = middle + Math.sign(inwards) * clamp(Math.abs(inwards), 0, Math.max(0, room)) * 0.7;
    }
    const fov = this.fov.update(view, dt);
    const yaw = this.yaw.update(aim, dt);
    const pitch = this.pitch.update(tilt, dt);
    const distance = Math.hypot(robot[0] - eye[0], robot[1] - eye[1], robot[2] - eye[2]);
    return {
      position: eye,
      target: [
        eye[0] + Math.sin(yaw) * Math.cos(pitch) * distance,
        eye[1] + Math.sin(pitch) * distance,
        eye[2] - Math.cos(yaw) * Math.cos(pitch) * distance,
      ],
      fov,
      up: UP,
      shift: CENTRED,
    };
  }
}

export const EYE_HEIGHT = 1.5;
/** Height of a finished tree in its container. */
const TREE_TOP = 0.2;
/** From the middle of a robot to its edge on the driver's side. */
const ROBOT_REACH = 0.21;
export const driverEye = (team: Team): Point => [
  START_POSES[team].x,
  EYE_HEIGHT - MAT_THICKNESS,
  // One step back from the wall: from closer by, robot and containers do not fit into one picture.
  WALL + WALL_THICKNESS + 0.8,
];

/** Distance from a point to the middle of the nearest container, seen from above. */
const nearestContainer = (x: number, z: number): number =>
  Math.min(...CONTAINER_SPOTS.map(({ position }) => Math.hypot(position[0] - x, position[2] - z)));

/**
 * Behind the robot. Close to a container it rises, comes nearer and steps to the side, because the
 * distance between claw and container cannot be judged from straight behind.
 */
class ChaseRig implements Rig {
  private readonly heading = new Follow(0.32);
  private readonly near = new Follow(0.55);
  private readonly target = [new Follow(0.16), new Follow(0.3), new Follow(0.16)] as const;

  update({ robot, heading, tool }: Subject, dt: number): CameraPose {
    const near = this.near.update(
      1 - smoothstep(0.24, 0.6, nearestContainer(tool[0], tool[2])),
      dt,
    );
    const yaw = this.heading.turn(heading, dt);
    const ahead = 0.27;
    const goal: Vec3 = [
      mix(robot[0] + Math.cos(heading) * ahead, tool[0], 0.75 * near),
      mix(robot[1] + 0.12, tool[1] + 0.05, 0.75 * near),
      mix(robot[2] - Math.sin(heading) * ahead, tool[2], 0.75 * near),
    ];
    const target = this.target.map((follow, i) => follow.update(goal[i]!, dt)) as Point;
    const distance = mix(1.25, 0.86, near);
    const pitch = mix(degrees(34), degrees(55), near);
    const from = yaw + Math.PI + mix(0, degrees(45), near);
    const flat = distance * Math.cos(pitch);
    return {
      position: clearWalls([
        target[0] + Math.cos(from) * flat,
        Math.max(target[1] + distance * Math.sin(pitch), WALL_HEIGHT + RAIL_CLEARANCE),
        target[2] - Math.sin(from) * flat,
      ]),
      target,
      fov: mix(degrees(48), degrees(42), near),
      up: UP,
      shift: CENTRED,
    };
  }
}

/** The camera from above stays under the beams of the hall, and sees the whole field from there. */
const ABOVE = { highest: 7.4, fov: degrees(38), gap: 0.012 } as const;
/** The outer edge of the rail, which is nearer to that camera than the mat. */
const RAIL = { out: WALL + WALL_THICKNESS, height: WALL_HEIGHT + 0.01 } as const;

/**
 * Straight down on the whole field, containers at the top. It is as large as the match display
 * leaves room for, and as near to the middle of the picture as that allows.
 */
class TopRig implements Rig {
  private readonly edges = [0, 1, 2, 3].map(() => new Follow(0.2));

  update({ aspect, covered }: Subject, dt: number): CameraPose {
    const goals = [covered.top, covered.bottom, covered.left, covered.right];
    const [top, bottom, left, right] = this.edges.map((edge, i) => edge.update(goals[i]!, dt)) as [
      number,
      number,
      number,
      number,
    ];
    // Everything in halves of the height of the picture.
    const half = Math.max(
      0.1,
      Math.min(1 - top - bottom, aspect * (1 - left - right)) - 2 * ABOVE.gap,
    );
    // The middle of the field, as far to the side as the display makes it go.
    const x = clamp(
      0,
      aspect * (2 * left - 1) + half + 2 * ABOVE.gap,
      aspect * (1 - 2 * right) - half - 2 * ABOVE.gap,
    );
    const tangent = Math.max(
      Math.tan(ABOVE.fov / 2),
      RAIL.out / half / (ABOVE.highest - RAIL.height),
    );
    return {
      position: [0, RAIL.height + RAIL.out / half / tangent, 0],
      target: [0, 0, 0],
      fov: 2 * Math.atan(tangent),
      up: [0, 0, -1],
      // Moving the picture, not the camera, keeps the view on all containers the same.
      shift: [x / aspect, bottom - top],
    };
  }
}

/** Over the robot's shoulder at the claw, from the side, so that both directions can be judged. */
class ClawRig implements Rig {
  private readonly heading = new Follow(0.22);
  private readonly near = new Follow(0.5);
  private readonly target = [new Follow(0.1), new Follow(0.18), new Follow(0.1)] as const;

  update({ heading, tool }: Subject, dt: number): CameraPose {
    const yaw = this.heading.turn(heading, dt);
    const goal: Vec3 = [tool[0], tool[1] + 0.012, tool[2]];
    const target = this.target.map((follow, i) => follow.update(goal[i]!, dt)) as Point;
    // Over a container the camera looks down more steeply, or the rim would hide the piece.
    const near = this.near.update(
      1 - smoothstep(0.12, 0.3, nearestContainer(tool[0], tool[2])),
      dt,
    );
    const distance = 0.5;
    const pitch = mix(degrees(40), degrees(55), near);
    const from = yaw + Math.PI + mix(degrees(52), degrees(46), near);
    const flat = distance * Math.cos(pitch);
    return {
      position: clearWalls([
        target[0] + Math.cos(from) * flat,
        target[1] + distance * Math.sin(pitch),
        target[2] - Math.sin(from) * flat,
      ]),
      target,
      fov: degrees(36),
      up: UP,
      shift: CENTRED,
    };
  }
}

const IDLE_PERIOD = 80;
const IDLE_FOV = degrees(32);
/** Looking down on the robot behind the menu. */
const IDLE_PITCH = degrees(15);
/** A drum around everything that the largest robot reaches while it turns and lifts. */
export const DRUM = { radius: 0.385, height: 0.475 } as const;
/** No robot fills the edges of the drum, so the picture may cut them off a little. */
const DRUM_FILLS = 1.13;

/** What the menu usually covers: a panel at the left and a name plate with arrows below the robot. */
export const MENU: Covered = { left: 0.46, bottom: 0.14 };
/** In a narrow window, up to this many pixels, the panel is nearly as wide and has no plate. */
export const NARROW_MENU: Covered & { readonly width: number } = {
  width: 860,
  left: 0.79,
  bottom: 0,
};

/** From how far away a drum fills what a page leaves free, for a camera that looks down on it. */
export function distanceTo(
  drum: { readonly radius: number; readonly height: number },
  view: { readonly fov: number; readonly pitch: number; readonly aspect: number },
  { left, bottom }: Covered,
): number {
  const { radius, height } = drum;
  // At a distance of one metre the picture is this large.
  const tall = 2 * Math.tan(view.fov / 2);
  const wide = tall * view.aspect;
  const [cos, sin] = [Math.cos(view.pitch), Math.sin(view.pitch)];
  const across = (2 * radius) / (wide * (1 - left));
  const upright = (height * cos + 2 * radius * sin) / (tall * (1 - bottom));
  return Math.max(across, upright) / DRUM_FILLS + radius * cos;
}

/** Puts the robot behind the menu into the middle of what the menu leaves free, and sways a little. */
export function idlePose(seconds: number, aspect: number, { left, bottom }: Covered): CameraPose {
  const phase = (seconds / IDLE_PERIOD) * 2 * Math.PI;
  const angle = degrees(-4) + degrees(6) * Math.sin(phase);
  const view = { fov: IDLE_FOV, pitch: IDLE_PITCH, aspect };
  const distance = distanceTo(DRUM, view, { left, bottom });
  const [cos, sin] = [Math.cos(IDLE_PITCH), Math.sin(IDLE_PITCH)];
  const target: Point = [IDLE_SPOT.x, DRUM.height / 2, IDLE_SPOT.z];
  return {
    position: [
      target[0] + Math.sin(angle) * cos * distance,
      target[1] + sin * distance,
      target[2] + Math.cos(angle) * cos * distance,
    ],
    target,
    fov: IDLE_FOV,
    up: UP,
    shift: [left, bottom],
  };
}

export const createRig = (mode: CameraMode): Rig => {
  switch (mode) {
    case 'driver':
      return new DriverRig();
    case 'chase':
      return new ChaseRig();
    case 'top':
      return new TopRig();
    case 'claw':
      return new ClawRig();
  }
};
