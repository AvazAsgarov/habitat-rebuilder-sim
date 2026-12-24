import type { CameraMode, PieceLook, Quality } from '../progress/types';
import type { SessionStatus } from '../modes/types';
import type { SceneFrame, WorldSetup } from '../sim/types';
import type { Team } from '../spec/field';

export interface ViewOptions {
  readonly quality: Quality;
  readonly pieceLook: PieceLook;
  readonly camera: CameraMode;
  /** Shows the landing ring under the claw. */
  readonly aimGuide: boolean;
}

export interface ViewStats {
  readonly fps: number;
  /** Quality in use now; differs from the setting when that is auto. */
  readonly quality: Exclude<Quality, 'auto'>;
  readonly drawCalls: number;
  readonly triangles: number;
}

/** The 3D picture. It knows nothing about physics or rules, it only draws what it is given. */
export interface GameView {
  /** Builds the pieces and robots of a match; replaces the previous ones. */
  load(setup: WorldSetup, player: Team): void;
  /** Latest positions. Drawing blends between the last two, so call it once per new frame. */
  push(scene: SceneFrame, status: SessionStatus, atMs: number): void;
  /** Slow camera move over a filled field, behind the menu. */
  showIdle(robotId: string): void;
  setOptions(options: ViewOptions): void;
  /** Draws one picture; call it from requestAnimationFrame. */
  render(nowMs: number): void;
  resize(width: number, height: number): void;
  stats(): ViewStats;
  dispose(): void;
}
