import type { CameraMode } from '../progress/types';
import { createRig, type CameraPose, type Rig, type Subject } from './cameras';
import { FreeRig } from './free-camera';
import { arrived, Walk } from './orbit';

/**
 * Holds the camera during a match. It takes the one that the player chose, walks from one to the
 * next, and lets the player look around by hand.
 */
export class Cameraman {
  private rig: Rig;
  private free: FreeRig | null = null;
  private shown: CameraPose | null = null;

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
    this.mode = mode;
    this.free = null;
    const next = createRig(mode);
    this.rig = this.shown && !this.isCalm() ? new Walk(this.rig, next) : next;
  }

  /** Shares of the height of the picture, to the right and down. */
  turn(right: number, down: number): void {
    this.hold()?.turn(right, down);
  }

  /** Below 1 comes nearer. */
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
    this.shown = this.rig.update(subject, dt);
    this.rig = arrived(this.rig);
    return this.shown;
  }

  /** The hand needs no way to go: it starts from the picture that is there. */
  private hold(): FreeRig | null {
    if (!this.free && this.shown) {
      this.rig = this.free = new FreeRig(this.shown, this.mode, this.isCalm());
    }
    return this.free;
  }
}
