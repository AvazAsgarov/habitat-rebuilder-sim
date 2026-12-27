/** After a match: a slow walk round the last tree, or round the robot, beside the result. */
import type { Vec3 } from '../shared/math';
import { degrees } from '../spec/units';
import { liftOver, type CameraPose, type Rig, type Subject } from './cameras';
import { Follow } from './follow';
import { distanceTo, DRUM } from './menu-view';
import { placeOn } from './orbit';
import type { Covered } from './types';

const FOV = degrees(34);
/** Steep enough to look into a container. */
const PITCH = degrees(31);
/**
 * Round from the driver's own view towards the middle of the field. Measured with all robots: from
 * 22 to 36 degrees whoever has just set the tree down does not hide it. Nearer to the driver's
 * view the arm is in front of it, further round the raised claw. On the other side of the driver's
 * view the bars of the wall cross a container in the corner.
 */
const ROUND = degrees(29);
/** To both sides of that. */
const SWING = degrees(7);
/** Seconds there and back. */
const PERIOD = 24;
/** A tree with some of its container. */
const TREE = { radius: 0.24, height: 0.3 } as const;
/** Behind a page that leaves nearly nothing free, the camera would have to leave the hall. */
const FARTHEST = 2.6;

export class LapRig implements Rig {
  private readonly left = new Follow(0.5);
  private readonly distance = new Follow(0.5);
  private seconds = 0;

  constructor(
    /** The foot of the tree; null for the robot. */
    private readonly tree: Vec3 | null,
    /** May change while the camera walks. */
    public covered: Covered,
    /** A still picture. */
    private readonly isCalm: boolean,
  ) {}

  update({ robot, aspect }: Subject, dt: number): CameraPose {
    if (!this.isCalm) this.seconds += dt;
    const drum = this.tree ? TREE : DRUM;
    const [x, , z] = this.tree ?? robot;
    const target: CameraPose['target'] = [x, drum.height / 2, z];
    const goal = Math.min(
      FARTHEST,
      distanceTo(drum, { fov: FOV, pitch: PITCH, aspect }, this.covered),
    );
    const { position, up } = placeOn({
      target,
      distance: this.isCalm ? goal : this.distance.update(goal, dt),
      azimuth: (x < 0 ? 1 : -1) * (ROUND + SWING * Math.sin((this.seconds / PERIOD) * 2 * Math.PI)),
      elevation: PITCH,
    });
    const left = this.isCalm ? this.covered.left : this.left.update(this.covered.left, dt);
    return {
      position: liftOver(position),
      target,
      fov: FOV,
      up,
      shift: [left, this.covered.bottom],
    };
  }
}
