/** Where the camera stands. Pure numbers, so that the limits can be tested without a screen. */
import { clamp, wrapAngle, type Vec3 } from '../shared/math';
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
import { IDLE_SPOT } from './idle';
import { orbitOf, placeOn } from './orbit';
import type { Covered } from './types';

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
}

export interface Rig {
  /** `dt` in seconds; Infinity jumps straight to the goal. */
  update(subject: Subject, dt: number): CameraPose;
}

const UP: Vec3 = [0, 1, 0];
const CENTRED = [0, 0] as const;
const WALL = FIELD_SIZE / 2;
/** The camera stays this far above the rail wherever it is not inside the field. */
export const RAIL_CLEARANCE = 0.14;

export const smoothstep = (from: number, to: number, value: number): number => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** A value that follows its goal like a well damped spring: no jerk, no overshoot. */
class Follow {
  private speed = 0;

  constructor(
    private readonly time: number,
    private value = NaN,
  ) {}

  update(goal: number, dt: number): number {
    if (Number.isNaN(this.value) || dt === Infinity) {
      this.value = goal;
      this.speed = 0;
      return goal;
    }
    const omega = 2 / this.time;
    const x = omega * dt;
    const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const change = this.value - goal;
    const temp = (this.speed + omega * change) * dt;
    this.speed = (this.speed - omega * temp) * decay;
    this.value = goal + (change + temp) * decay;
    return this.value;
  }

  /** For angles: takes the short way round. */
  turn(goal: number, dt: number): number {
    const now = Number.isNaN(this.value) ? goal : this.value;
    return this.update(now + wrapAngle(goal - now), dt);
  }
}

/** Lifts a camera that hangs over or behind the wall, so that the rail never blocks the view. */
export function clearWalls(position: Point): Point {
  const beyond = Math.max(Math.abs(position[0]), Math.abs(position[2])) - (WALL - 0.12);
  if (beyond <= 0) return position;
  const lowest = WALL_HEIGHT + RAIL_CLEARANCE;
  const lift = 0.85 * Math.min(beyond, 0.6);
  return [position[0], Math.max(position[1] + lift, lowest), position[2]];
}

/**
 * Shares of the picture that the match display covers: the score at the top, the key help at the
 * bottom. Measured at 1366 x 768, where the key help needs two lines.
 */
const COVERED = { top: 0.13, bottom: 0.13 } as const;
/** Everything that matters keeps this share of the picture away from the display. */
const MARGIN = 0.02;

/**
 * Tilt and field of view for a picture that shows everything between two directions, given as
 * angles above the horizon, in the part that the display leaves free.
 */
function fitBetween(low: number, high: number, least: number, most: number): [number, number] {
  // As shares of half the picture, above and below its middle.
  const above = 1 - 2 * (COVERED.top + MARGIN);
  const below = 1 - 2 * (COVERED.bottom + MARGIN);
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

const liftOver = (position: Point): Point => [
  position[0],
  Math.max(position[1], lowestAt(position)),
  position[2],
];

/** The driver's own eyes: outside the wall, behind the Starting Plot. */
export class DriverRig implements Rig {
  private readonly yaw = new Follow(0.7);
  private readonly pitch = new Follow(0.7);
  private readonly fov = new Follow(0.9);

  update({ team, robot, tool, aspect }: Subject, dt: number): CameraPose {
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
      [tilt, view] = fitBetween(Math.min(...pitches), Math.max(...pitches), least, degrees(65));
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
export const nearestContainer = (x: number, z: number): number =>
  Math.min(...CONTAINER_SPOTS.map(({ position }) => Math.hypot(position[0] - x, position[2] - z)));

/**
 * Behind the robot. Close to a container it rises, comes nearer and steps to the side, because the
 * distance between claw and container cannot be judged from straight behind.
 */
export class ChaseRig implements Rig {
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

/** Straight down on the whole field, containers at the top and free of the match display. */
export class TopRig implements Rig {
  update({ aspect }: Subject): CameraPose {
    // Wide enough that the camera stays under the beams of the hall.
    const fov = degrees(38);
    const { top, bottom } = COVERED;
    const height = (2 * (WALL + 0.06)) / (1 - top - bottom) / Math.min(1, aspect);
    const z = (-(top - bottom) / 2) * height;
    return {
      position: [0, height / 2 / Math.tan(fov / 2), z],
      target: [0, 0, z],
      fov,
      up: [0, 0, -1],
      shift: CENTRED,
    };
  }
}

/** Over the robot's shoulder at the claw, from the side, so that both directions can be judged. */
export class ClawRig implements Rig {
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
const DRUM = { radius: 0.385, height: 0.475 } as const;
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

/** Puts the robot behind the menu into the middle of what the menu leaves free, and sways a little. */
export function idlePose(seconds: number, aspect: number, { left, bottom }: Covered): CameraPose {
  const phase = (seconds / IDLE_PERIOD) * 2 * Math.PI;
  const angle = degrees(-4) + degrees(6) * Math.sin(phase);
  const { radius, height } = DRUM;
  // At a distance of one metre the picture is this large.
  const tall = 2 * Math.tan(IDLE_FOV / 2);
  const wide = tall * aspect;
  const [cos, sin] = [Math.cos(IDLE_PITCH), Math.sin(IDLE_PITCH)];
  const distance =
    Math.max(
      (2 * radius) / (wide * (1 - left)),
      (height * cos + 2 * radius * sin) / (tall * (1 - bottom)),
    ) /
      DRUM_FILLS +
    radius * cos;
  const target: Point = [IDLE_SPOT.x, height / 2, IDLE_SPOT.z];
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

/** Radians for a drag over the whole height of the picture. */
const DRAG = Math.PI * 1.1;
/** The hand is steadier than the mouse. */
const HAND = 0.12;

/** A camera that the player holds: a drag walks round the robot, the wheel comes nearer. */
export interface Handheld extends Rig {
  /** Shares of the height of the picture, to the right and down. */
  turn(right: number, down: number): void;
  /** Below 1 comes nearer. `at` is the pointer, from -1 to 1 in both directions. */
  zoom(factor: number, at: readonly [number, number]): void;
}

const LOWEST = degrees(3);
const STEEPEST = degrees(88);

/** Any side, any height, any distance. It starts from the camera before it, so nothing jumps. */
export class FreeRig implements Handheld {
  private azimuth = 0;
  private elevation = degrees(38);
  private distance = 1.7;
  private eases: { azimuth: Follow; elevation: Follow; distance: Follow; fov: Follow };
  private target = [new Follow(0.3), new Follow(0.3), new Follow(0.3)] as const;
  private placed: boolean;

  constructor(from: CameraPose | null) {
    this.placed = from !== null;
    this.eases = this.easesFrom(NaN, NaN, NaN, NaN);
    if (!from) return;
    const { azimuth, elevation, distance, target } = orbitOf(from);
    this.eases = this.easesFrom(azimuth, elevation, distance, from.fov);
    this.target = [
      new Follow(0.3, target[0]),
      new Follow(0.3, target[1]),
      new Follow(0.3, target[2]),
    ];
    this.azimuth = azimuth;
    this.elevation = clamp(elevation, degrees(20), degrees(70));
    this.distance = clamp(distance, 1.1, 2.6);
  }

  turn(right: number, down: number): void {
    this.azimuth -= right * DRAG;
    this.elevation = clamp(this.elevation + down * DRAG, LOWEST, STEEPEST);
  }

  zoom(factor: number): void {
    this.distance = clamp(this.distance * factor, 0.45, 4.5);
  }

  update({ robot, heading }: Subject, dt: number): CameraPose {
    // It has no jump to make: either it starts from the picture before it, or everything is new.
    if (dt === Infinity && this.placed) dt = 0;
    if (!this.placed) this.azimuth = heading - Math.PI / 2;
    this.placed = true;
    const { eases } = this;
    const goal: Vec3 = [robot[0], robot[1] + 0.16, robot[2]];
    const target = this.target.map((follow, i) => follow.update(goal[i]!, dt)) as Point;
    const place = placeOn({
      target,
      distance: eases.distance.update(this.distance, dt),
      azimuth: eases.azimuth.update(this.azimuth, dt),
      elevation: eases.elevation.update(this.elevation, dt),
    });
    return {
      position: liftOver(place.position),
      target,
      fov: eases.fov.update(degrees(45), dt),
      up: place.up,
      shift: CENTRED,
    };
  }

  private easesFrom(azimuth: number, elevation: number, distance: number, fov: number) {
    return {
      azimuth: new Follow(HAND, azimuth),
      elevation: new Follow(HAND, elevation),
      distance: new Follow(HAND, distance),
      fov: new Follow(0.4, fov),
    };
  }
}

/** As near as the smallest screw can still be seen as one, and a little back. */
const MENU_ZOOM = { nearest: 0.16, farthest: 1.2 } as const;

/** Lets the player take the robot in the menu into the hand. Until then it only sways a little. */
export class MenuHand {
  private azimuth = 0;
  private elevation = 0;
  private near = 1;
  /** From the middle of the robot to the detail that the player looks at. */
  private aside: Vec3 = [0, 0, 0];
  private readonly eases = [HAND, HAND, HAND, HAND, HAND, HAND].map((time) => new Follow(time));
  private last: CameraPose | null = null;

  turn(right: number, down: number): void {
    this.azimuth -= right * DRAG;
    this.elevation += down * DRAG;
  }

  /** What is under the pointer stays there. */
  zoom(factor: number, at: readonly [number, number], aspect: number): void {
    const near = clamp(this.near * factor, MENU_ZOOM.nearest, MENU_ZOOM.farthest);
    const { last } = this;
    if (last) {
      const { azimuth, distance } = orbitOf(last);
      const half = Math.tan(last.fov / 2) * distance * (1 - near / this.near);
      const right = (at[0] - last.shift[0]) * half * aspect;
      const up = (at[1] - last.shift[1]) * half;
      this.aside = [
        this.aside[0] + Math.cos(azimuth) * right + last.up[0] * up,
        this.aside[1] + last.up[1] * up,
        this.aside[2] - Math.sin(azimuth) * right + last.up[2] * up,
      ];
    }
    this.near = near;
    // From farther away there is nothing beside the robot to look at.
    const reach = 0.5 * Math.max(0, 1 - near);
    const far = Math.hypot(...this.aside);
    if (far > reach) this.aside = this.aside.map((value) => (value * reach) / far) as Point;
  }

  letGo(): void {
    [this.azimuth, this.elevation, this.near, this.aside] = [0, 0, 1, [0, 0, 0]];
  }

  /** True while the player looks at a detail: then the robot should hold still. */
  get isNear(): boolean {
    return this.near < 0.75;
  }

  update(menu: CameraPose, dt: number): CameraPose {
    const base = orbitOf(menu);
    const lowest = Math.asin((0.03 - base.target[1]) / (base.distance * this.near));
    const elevation = clamp(base.elevation + this.elevation, lowest, STEEPEST);
    this.elevation = elevation - base.elevation;
    const goals = [this.azimuth, this.elevation, this.near, ...this.aside];
    const [turned, raised, near, x, y, z] = this.eases.map((ease, i) => ease.update(goals[i]!, dt));
    const target: Point = [
      base.target[0] + x!,
      Math.max(0.01, base.target[1] + y!),
      base.target[2] + z!,
    ];
    const place = placeOn({
      target,
      distance: base.distance * near!,
      azimuth: base.azimuth + turned!,
      elevation: base.elevation + raised!,
    });
    this.last = { ...menu, ...place, position: liftOver(place.position), target };
    return this.last;
  }
}

/** `from` is the picture before the change; only the free camera goes on from there. */
export const createRig = (mode: CameraMode, from: CameraPose | null = null): Rig => {
  switch (mode) {
    case 'driver':
      return new DriverRig();
    case 'chase':
      return new ChaseRig();
    case 'top':
      return new TopRig();
    case 'claw':
      return new ClawRig();
    case 'free':
      return new FreeRig(from);
  }
};
