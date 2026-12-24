/**
 * A camera pose seen as a place on a ball round the point it looks at. That is how a hand holds a
 * camera: it walks round something, comes nearer or climbs higher.
 */
import { add, clamp, dot, length, scale, sub, wrapAngle, type Vec3 } from '../shared/math';
import { degrees } from '../spec/units';
import type { CameraPose } from './cameras';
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
 * The way from one picture to a camera that may be moving itself: an arc round what both look at,
 * never a straight line through it.
 */
export class Walk {
  private start: Orbit | null = null;
  /**
   * The way round, decided once. A robot that turns meanwhile must not send the camera round the
   * other side.
   */
  private turned: number | null = null;
  private seconds = 0;
  private age = 0;

  constructor(private readonly from: CameraPose) {}

  get isOver(): boolean {
    return this.turned !== null && this.age >= this.seconds;
  }

  /** `along` is how far the picture before would have gone with the robot by now. */
  step(goal: CameraPose, dt: number, along: Vec3 = [0, 0, 0]): CameraPose {
    const { from } = this;
    const b = orbitOf(goal);
    const a = (this.start ??= orbitOf(lookPast(from, goal.target)));
    const ahead = b.azimuth - a.azimuth;
    if (this.turned === null) {
      this.turned = wrapAngle(ahead);
      this.seconds = secondsFor(a, b);
    }
    this.turned += wrapAngle(ahead - this.turned);
    this.age += dt;
    if (this.isOver) return goal;
    const t = easeInOut(this.age / this.seconds);
    // Even steps for the eye: from 4 m to 2 m looks like as much as from 1 m to 0.5 m.
    const distance = a.distance * (b.distance / a.distance) ** t;
    // While the camera comes nearer, what it is going to look at must not leave the picture.
    const isNearer = Math.abs(Math.log(b.distance / a.distance)) > 0.01;
    const s = isNearer ? (distance - a.distance) / (b.distance - a.distance) : t;
    const target: CameraPose['target'] = [
      mix(a.target[0] + along[0], b.target[0], s),
      mix(a.target[1] + along[1], b.target[1], s),
      mix(a.target[2] + along[2], b.target[2], s),
    ];
    return {
      ...placeOn({
        target,
        distance,
        azimuth: a.azimuth + this.turned * t,
        elevation: mix(a.elevation, b.elevation, t),
      }),
      target,
      fov: mix(from.fov, goal.fov, t),
      shift: [mix(from.shift[0], goal.shift[0], t), mix(from.shift[1], goal.shift[1], t)],
    };
  }
}

/**
 * The same picture, looking at the point of its line of sight that is nearest to `goal`. So
 * the way from here to there has nothing to do with how far away the old target was.
 */
export function lookPast(pose: CameraPose, goal: Vec3): CameraPose {
  const sight = sub(pose.target, pose.position);
  const whole = length(sight);
  const along = dot(sub(goal, pose.position), sight) / whole;
  if (along < 0.2 * whole) return pose;
  return { ...pose, target: [...add(pose.position, scale(sight, along / whole))] };
}
