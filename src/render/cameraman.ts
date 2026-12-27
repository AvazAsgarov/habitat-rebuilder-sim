import type { CameraMode } from '../progress/types';
import type { Vec3 } from '../shared/math';
import { createRig, type CameraPose, type Rig, type Subject } from './cameras';
import { FreeRig } from './free-camera';
import { LapRig } from './lap';
import { arrived, Walk } from './orbit';
import type { LookRig } from './spot/look-rig';
import type { Covered, SpotWalk } from './types';

/**
 * Holds the camera during a match. It takes the one that the player chose, walks from one to the
 * next, and lets the player look around by hand.
 */
export class Cameraman {
  private rig: Rig;
  private free: FreeRig | null = null;
  private lap: LapRig | null = null;
  /** In a replay: at the spot of the decision. */
  private spot: LookRig | null = null;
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

  /** The chosen camera has the picture: nobody holds it, and nothing else is to be seen. */
  isAt(mode: CameraMode): boolean {
    return this.mode === mode && !this.free && !this.lap && !this.spot;
  }

  /** A new match begins with a new picture. */
  begin(): void {
    this.shown = null;
    this.choose(this.mode);
  }

  /** `isFree` says where there is room for a camera, if it has to go round things. */
  choose(mode: CameraMode, isFree?: (point: Vec3) => boolean): void {
    this.mode = mode;
    this.lap = this.spot = null;
    this.walkTo(createRig(mode), isFree);
  }

  /** The match is over: slowly round this tree, or round the robot. Again for another page size. */
  goRound(tree: Vec3 | null, covered: Covered): void {
    if (this.lap) {
      this.lap.covered = covered;
      return;
    }
    this.lap = new LapRig(tree, covered, this.isCalm());
    this.walkTo(this.lap);
  }

  /** To the spot of a scene. A new scene is a cut: the picture before showed another time. */
  lookAt(spot: LookRig, isNewScene: boolean, isFree?: (point: Vec3) => boolean): void {
    this.lap = null;
    if (isNewScene) this.shown = null;
    this.walkTo(spot, isFree);
    this.spot = spot;
  }

  /** Goes on until the next call. Only the camera at the spot walks. */
  walk(walk: SpotWalk): void {
    this.spot?.walk(walk);
  }

  /** Shares of the height of the picture, to the right and down. */
  turn(right: number, down: number): void {
    (this.spot ?? this.hold())?.turn(right, down);
  }

  /** Below 1 comes nearer. */
  zoom(factor: number): void {
    (this.spot ?? this.hold())?.zoom(factor);
  }

  /** Back to the chosen camera. False when the player did not hold it. */
  letGo(): boolean {
    this.spot?.letGo();
    if (!this.free) return false;
    this.choose(this.mode);
    return true;
  }

  update(subject: Subject, dt: number): CameraPose {
    this.shown = this.rig.update(subject, dt);
    this.rig = arrived(this.rig);
    return this.shown;
  }

  private walkTo(next: Rig, isFree?: (point: Vec3) => boolean): void {
    this.free = null;
    this.rig = this.shown && !this.isCalm() ? new Walk(this.rig, next, isFree) : next;
  }

  /** The hand needs no way to go: it starts from the picture that is there. */
  private hold(): FreeRig | null {
    if (!this.free && this.shown) {
      this.rig = this.free = new FreeRig(this.shown, this.mode, this.isCalm());
    }
    return this.free;
  }
}
