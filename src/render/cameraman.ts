import type { CameraMode } from '../progress/types';
import { sub, type Vec3 } from '../shared/math';
import { createRig, type CameraPose, type Rig, type Subject } from './cameras';
import { FreeRig } from './free-camera';
import { Walk } from './orbit';

/**
 * Holds the camera during a match. It takes the one that the player chose, walks from one to the
 * next, and lets the player look around by hand.
 */
export class Cameraman {
  private rig: Rig;
  private free: FreeRig | null = null;
  private shown: CameraPose | null = null;
  private walk: Walk | null = null;
  /** Where the claw was when a camera that follows it was left. */
  private leftAt: Vec3 | null = null;
  private claw: Vec3 | null = null;

  constructor(
    private mode: CameraMode,
    /** The player asked the system for less motion: every change is a cut. */
    private readonly isCalm: () => boolean,
  ) {
    this.rig = createRig(mode);
  }

  /** The player holds the camera. */
  get isFree(): boolean {
    return this.free !== null;
  }

  /** A new match begins with a new picture. */
  begin(): void {
    this.shown = null;
    this.choose(this.mode);
  }

  choose(mode: CameraMode): void {
    this.leftAt = this.free || this.isFollowing ? this.claw : null;
    this.mode = mode;
    this.free = null;
    this.rig = createRig(mode);
    this.walk = this.shown && !this.isCalm() ? new Walk(this.shown) : null;
  }

  /** Shares of the height of the picture, to the right and down. */
  turn(right: number, down: number): void {
    this.hold()?.turn(right, down);
  }

  /** Below 1 comes nearer to the robot. */
  zoom(factor: number): void {
    this.hold()?.zoom(factor);
  }

  /** Back to the chosen camera. False when the player did not hold it. */
  letGo(): boolean {
    if (!this.free) return false;
    this.choose(this.mode);
    return true;
  }

  update(subject: Subject, dt: number): CameraPose {
    const goal = this.rig.update(subject, dt);
    this.claw = subject.tool;
    const along = this.leftAt ? sub(subject.tool, this.leftAt) : undefined;
    this.shown = this.walk?.step(goal, dt, along) ?? goal;
    if (this.walk?.isOver) this.walk = null;
    return this.shown;
  }

  /** The chosen camera drives and turns with the robot. */
  private get isFollowing(): boolean {
    return this.mode === 'chase' || this.mode === 'claw';
  }

  /** The free camera needs no way to go: it starts from the picture that is there. */
  private hold(): FreeRig | null {
    if (!this.free && this.shown) {
      this.rig = this.free = new FreeRig(this.shown, this.isFollowing, this.isCalm());
      this.walk = null;
    }
    return this.free;
  }
}
