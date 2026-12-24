/**
 * A camera pose seen as a place on a ball round the point it looks at. That is how a hand holds a
 * camera: it walks round something, comes nearer or climbs higher.
 */
import { add, clamp, dot, length, scale, sub, wrapAngle, type Vec3 } from '../shared/math';
import { degrees } from '../spec/units';
import { depthOf, liftOver, type CameraPose, type Rig, type Subject } from './cameras';
import { mix } from './follow';

export interface Orbit {
  /** The point in the middle of the picture. */
  readonly target: Vec3;
  readonly distance: number;
  /** Direction from the target to the camera, seen from above: 0 is towards the drivers. */
  readonly azimuth: number;
  /** Angle above the horizon. */
  readonly elevation: number;
}

/** Radians for a drag over the whole height of the picture. */
export const DRAG = Math.PI * 1.1;
/** How low and how steep a hand may hold the camera. */
export const LOWEST = degrees(3);
export const STEEPEST = degrees(88);

export function orbitOf({ position, target, up }: Pick<CameraPose, 'position' | 'target' | 'up'>) {
  const [x, y, z] = [position[0] - target[0], position[1] - target[1], position[2] - target[2]];
  const flat = Math.hypot(x, z);
  const distance = Math.hypot(flat, y);
  // Straight above, only the upper edge of the picture tells where the camera came from.
  const azimuth = flat > 1e-4 * distance ? Math.atan2(x, z) : Math.atan2(-up[0], -up[2]);
  return { target, distance, azimuth, elevation: Math.atan2(y, flat) } satisfies Orbit;
}

/** Position and upper edge of the camera. The horizon is always level. */
export function placeOn({ target, distance, azimuth, elevation }: Orbit) {
  const [sinA, cosA] = [Math.sin(azimuth), Math.cos(azimuth)];
  const [sinE, cosE] = [Math.sin(elevation), Math.cos(elevation)];
  return {
    position: [
      target[0] + sinA * cosE * distance,
      target[1] + sinE * distance,
      target[2] + cosA * cosE * distance,
    ],
    up: [-sinA * sinE, cosE, -cosA * sinE],
  } satisfies Partial<CameraPose>;
}

/** Seconds that a calm camera takes for the way: a short one for a small change. */
function secondsFor(a: Orbit, b: Orbit): number {
  const turn = Math.abs(wrapAngle(b.azimuth - a.azimuth)) + Math.abs(b.elevation - a.elevation);
  const nearer = Math.abs(Math.log(b.distance / a.distance));
  const aside = Math.hypot(...a.target.map((value, i) => b.target[i]! - value));
  return clamp(0.45 + 0.18 * turn + 0.12 * nearer + 0.12 * aside, 0.5, 1.2);
}

/** Starts and ends without a jerk. */
const easeInOut = (t: number): number => t * t * t * (t * (6 * t - 15) + 10);

/**
 * The way from one camera to the next: an arc round what they look at, never a straight line
 * through it. Both cameras go on working until the end, so nothing stops dead on the way.
 */
export class Walk implements Rig {
  /**
   * The way round, decided once. A robot that turns meanwhile must not send the camera round the
   * other side.
   */
  private turned: number | null = null;
  private seconds = 0;
  private age = 0;

  /** @param isFree Is there room for a camera? If not everywhere on the way, the walk is a cut. */
  constructor(
    private from: Rig,
    readonly to: Rig,
    private readonly isFree?: (point: Vec3) => boolean,
  ) {}

  update(subject: Subject, dt: number): CameraPose {
    const [from, to] = [this.from.update(subject, dt), this.to.update(subject, dt)];
    this.from = arrived(this.from);
    const [a, b] = [orbitOf(lookPast(from, to.target)), orbitOf(to)];
    const ahead = b.azimuth - a.azimuth;
    if (this.turned === null) {
      this.turned = wrapAngle(ahead);
      const { turned, isFree } = this;
      const isClear = !isFree || SAMPLES.every((t) => isFree(poseOn(from, to, turned, t).position));
      this.seconds = isClear ? secondsFor(a, b) : 0;
    }
    this.turned += wrapAngle(ahead - this.turned);
    this.age += dt;
    if (this.isOver) return to;
    return poseOn(from, to, this.turned, easeInOut(this.age / this.seconds));
  }

  get isOver(): boolean {
    return this.turned !== null && this.age >= this.seconds;
  }
}

/** Places on the way that are looked at before the camera goes. */
const SAMPLES = Array.from({ length: 24 }, (_, i) => (i + 1) / 25);

/** A picture on the way between two others, from 0 to 1. `turned` is the way round in radians. */
function poseOn(from: CameraPose, to: CameraPose, turned: number, t: number): CameraPose {
  const [a, b] = [orbitOf(lookPast(from, to.target)), orbitOf(to)];
  // Even steps for the eye: from 4 m to 2 m looks like as much as from 1 m to 0.5 m.
  const distance = a.distance * (b.distance / a.distance) ** t;
  // While the camera comes nearer, what it is going to look at must not leave the picture.
  const isNearer = Math.abs(Math.log(b.distance / a.distance)) > 0.01;
  const s = isNearer ? (distance - a.distance) / (b.distance - a.distance) : t;
  const target: CameraPose['target'] = [
    mix(a.target[0], b.target[0], s),
    mix(a.target[1], b.target[1], s),
    mix(a.target[2], b.target[2], s),
  ];
  const { position, up } = placeOn({
    target,
    distance,
    azimuth: a.azimuth + turned * t,
    elevation: mix(a.elevation, b.elevation, t),
  });
  return {
    position: liftOver(position, mix(depthOf(from.position), depthOf(to.position), t)),
    target,
    fov: mix(from.fov, to.fov, t),
    up,
    shift: [mix(from.shift[0], to.shift[0], t), mix(from.shift[1], to.shift[1], t)],
  };
}

/** At the end of a walk, the camera that it went to. */
export const arrived = (rig: Rig): Rig => (rig instanceof Walk && rig.isOver ? rig.to : rig);

/**
 * The same picture, looking at the point of its line of sight that is nearest to `goal`. So the way
 * from here to there has nothing to do with how far away the old target was.
 */
export function lookPast(pose: CameraPose, goal: Vec3): CameraPose {
  const sight = sub(pose.target, pose.position);
  const whole = length(sight);
  const along = Math.max(0.2 * whole, dot(sub(goal, pose.position), sight) / whole);
  return { ...pose, target: [...add(pose.position, scale(sight, along / whole))] };
}
