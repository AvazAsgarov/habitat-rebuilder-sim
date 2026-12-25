/** The camera in the player's hand during a match. */
import type { CameraMode } from '../progress/types';
import { clamp, sub, type Vec3 } from '../shared/math';
import { depthOf, liftOver, type CameraPose, type Point, type Rig, type Subject } from './cameras';
import { Follow } from './follow';
import { DRAG, lookPast, LOWEST, orbitOf, placeOn, STEEPEST, type Orbit } from './orbit';

/** The hand is steadier than the mouse. */
export const HAND = 0.12;
const NEAREST = 0.45;
/** The claw is small, and nothing stands round it. */
const NEAREST_TO_CLAW = 0.2;
const FARTHEST = 4.5;
/** The robot may run ahead of the camera by this share of half the picture. */
const LAG = 0.3;

/** Seconds until what it looks at has come to the middle of the picture. */
const CENTRE = 0.45;

/**
 * It goes on exactly from the picture of the camera before it, at the same distance, and brings the
 * robot into the middle, or the claw if that camera looked at the claw. From there a drag walks
 * round it and the wheel comes nearer.
 */
export class FreeRig implements Rig {
  private start:
    (Orbit & { readonly heading: number; readonly aside: Vec3; readonly depth: number }) | null =
    null;
  private turned = 0;
  private raised = 0;
  private near = 1;
  private readonly ease = {
    turned: new Follow(HAND, 0),
    raised: new Follow(HAND, 0),
    near: new Follow(HAND, 1),
  };
  private readonly aside: Follow;
  private readonly target = [new Follow(0.2), new Follow(0.2), new Follow(0.2)] as const;
  private readonly heading = new Follow(0.32);

  /**
   * @param from The last picture.
   * @param before Whose picture it was.
   * @param isCalm The player wants less motion: the robot is in the middle at once.
   */
  constructor(
    private readonly from: CameraPose,
    private readonly before: CameraMode,
    isCalm: boolean,
  ) {
    this.aside = new Follow(CENTRE, isCalm ? 0 : 1);
  }

  /** Shares of the height of the picture, to the right and down. */
  turn(right: number, down: number): void {
    this.turned -= right * DRAG;
    this.raised += down * DRAG;
  }

  /** Below 1 comes nearer. */
  zoom(factor: number): void {
    this.near *= factor;
  }

  update({ robot, heading, tool }: Subject, dt: number): CameraPose {
    const isAtClaw = this.before === 'claw';
    const goal: Vec3 = isAtClaw ? tool : [robot[0], robot[1] + 0.16, robot[2]];
    const start = (this.start ??= this.startAt(goal, heading));
    // The limits hold for the hand itself: a drag back answers at once.
    this.raised = clamp(this.raised, LOWEST - start.elevation, STEEPEST - start.elevation);
    this.near = clamp(
      this.near,
      Math.min(1, (isAtClaw ? NEAREST_TO_CLAW : NEAREST) / start.distance),
      Math.max(1, FARTHEST / start.distance),
    );
    const { ease } = this;
    const fov = this.from.fov;
    const distance = start.distance * ease.near.update(this.near, dt);
    // The cameras behind the robot and at the claw turn with it, so the hand does too.
    const along = this.heading.turn(heading, dt) - start.heading;
    const isCarried = isAtClaw || this.before === 'chase';
    const middle = this.follow(goal, LAG * Math.tan(fov / 2) * distance, dt);
    const aside = this.aside.update(0, dt);
    const target = middle.map((value, i) => value + start.aside[i]! * aside) as Point;
    const { position, up } = placeOn({
      target,
      distance,
      azimuth: start.azimuth + ease.turned.update(this.turned, dt) + (isCarried ? along : 0),
      elevation: start.elevation + ease.raised.update(this.raised, dt),
    });
    const [right, above] = this.from.shift;
    return {
      position: liftOver(position, start.depth * aside),
      target,
      fov,
      up,
      shift: [right * aside, above * aside],
    };
  }

  private startAt(goal: Vec3, heading: number) {
    const start = orbitOf(lookPast(this.from, goal));
    const depth = depthOf(this.from.position);
    return { ...start, heading, aside: sub(start.target, goal), depth };
  }

  /** Softly behind the robot, but never so far that a fast robot leaves the picture. */
  private follow(goal: Vec3, reach: number, dt: number): Point {
    const soft = this.target.map((follow, i) => follow.update(goal[i]!, dt));
    const behind = Math.hypot(...soft.map((value, i) => value - goal[i]!));
    const share = Math.min(1, reach / Math.max(behind, 1e-9));
    return soft.map((value, i) => goal[i]! + (value - goal[i]!) * share) as Point;
  }
}
