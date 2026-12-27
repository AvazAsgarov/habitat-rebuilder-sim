import type { CameraMode, PieceLook, Quality } from '../progress/types';
import type { Clip } from '../modes/clips';
import type { Moment, SessionStatus } from '../modes/types';
import type { Track } from '../replay/track';
import type { Vec3 } from '../shared/math';
import type { SceneFrame, WorldSetup } from '../sim/types';
import type { Team } from '../spec/field';

/** What each player chooses for their own picture. */
export interface PlayerView {
  readonly camera: CameraMode;
  /** Shows the landing ring under the claw. */
  readonly aimGuide: boolean;
}

export interface ViewOptions extends PlayerView {
  readonly quality: Quality;
  readonly pieceLook: PieceLook;
  /** People have come to watch, and the hall is full. Without it: empty, as behind the menu. */
  readonly crowd?: boolean;
  /** For the half of the friend. */
  readonly friend?: PlayerView;
}

export interface ViewStats {
  readonly fps: number;
  /** Quality in use now; differs from the setting when that is auto. */
  readonly quality: Exclude<Quality, 'auto'>;
  readonly drawCalls: number;
  readonly triangles: number;
}

/** What the menu hides of the picture, as shares of its width and height. */
export interface Covered {
  /** The panel at the left. */
  readonly left: number;
  /** The name plate at the bottom, beside the panel. */
  readonly bottom: number;
}

/** What the match display hides at each edge of the picture, as shares of its height and width. */
export interface Edges {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  /** Plates in the corners of what is left free. Only a picture of many things makes room for them. */
  readonly corners?: {
    readonly topLeft?: Size;
    readonly bottomLeft?: Size;
    readonly bottomRight?: Size;
  };
}

/** Shares of the width and the height of the picture. */
export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface IdleOptions {
  /** The robot stands in the middle of what is left free. Without it: the usual size of the menu. */
  readonly covered?: Covered;
  /** The robot wears the colour of the side that the player has chosen. Without it: blue. */
  readonly team?: Team;
  /** One still picture. Without it: what the system says about reduced motion. */
  readonly calm?: boolean;
}

/** A replay has one more camera than a match: at the spot where the referee decided. */
export type ReplayCamera = 'spot' | CameraMode;

/** What somebody who judges a match looks at: all of it, or what belongs to one team. */
export type Overview =
  | 'field'
  /** `robot`: what is round the robot of this team, wherever it drives. */
  | { readonly team: Team; readonly part: 'robot' | 'side' | 'containers' };

/** How the camera at the spot walks while keys are held down, each from -1 to 1. */
export interface SpotWalk {
  readonly right: number;
  readonly up: number;
  readonly nearer: number;
}

/**
 * The 3D picture. It knows nothing about physics or rules, it only draws what it is given.
 * Wherever a player may be named, no name means the first one.
 */
export interface GameView {
  /**
   * Draws what was built last for the first time, and settles when the graphics card has finished
   * that picture. A slow card needs seconds for it. Until then `render` would hold up the page.
   */
  firstPicture(): Promise<void>;
  /**
   * Builds the pieces and robots of a match; replaces the previous ones. One player has the whole
   * picture. Two have a half each, the first one on the left.
   */
  load(setup: WorldSetup, players: readonly Team[]): void;
  /** Latest positions. Drawing blends between the last two, so call it once per new frame. */
  push(scene: SceneFrame, status: SessionStatus, atMs: number): void;
  /**
   * One picture of a replay, exactly as it was. Nothing else that belongs to live play is on it, such
   * as points that fly up. The next `push` ends the replay, with its marks and cameras.
   */
  show(scene: SceneFrame, status: SessionStatus): void;
  /**
   * In a replay: goes to where the referee decided, to the side from which it can be seen best.
   * `decision` is the picture of that moment. Call it before the first picture of a scene.
   */
  lookAt(clip: Clip, decision: SceneFrame): void;
  /**
   * Another camera for the replay. The one that was chosen for the match stays as it is. It follows
   * this player: whoever the scene is about, if that is a player.
   */
  lookFrom(camera: ReplayCamera, player?: Team): void;
  /** In a replay: from in front at a whole part of the field. It turns like the camera at a spot. */
  lookOver(place: Overview): void;
  /** Goes on until the next call. It moves only the camera at the spot. */
  walk(walk: SpotWalk): void;
  /**
   * Says that the picture shows the decision of this scene: what touched what stands out, with a mark
   * on the spot. Null takes it away.
   */
  mark(clip: Clip | null): void;
  /**
   * Shows points and penalties at the place where they happened. Give it the moments of every update
   * during a match. Moments without a place, such as a new leader, belong to the screens.
   */
  celebrate(moments: readonly Moment[]): void;
  /**
   * The match went back in time. Points that still fly belong to the lost seconds: none of them stays
   * as long as the way back is. Call it before `celebrate` gets what happens from there on.
   */
  forget(): void;
  /**
   * A see-through robot that drives the way of an earlier run, or null for none. Its clock is the
   * value of the drill, so it waits on the start line until the run begins. Call it after `load`.
   */
  setGhost(track: Track | null): void;
  /**
   * Stops and continues the points and leaves on the field. Call it when a match is paused and when
   * it goes on. After `load` nothing is paused.
   */
  pause(paused: boolean): void;
  /**
   * The match display hides another part of the half of this player. Without a player: of a picture
   * that nobody shares, in a match for one and in every replay.
   */
  coverMatch(edges: Edges, player?: Team): void;
  /**
   * After a match: the camera goes slowly round this tree, or round this player's robot, beside
   * what the result hides of the picture. Of two halves the one of this player grows to the whole
   * picture. Call it again when what is hidden changes. The next `load` ends it.
   */
  goRound(tree: Vec3 | null, covered: Covered, player?: Team): void;
  /**
   * The scene behind the menu. The robot turns slowly and shows what it can do. Call it again for
   * another robot, which takes no time once the menu has been open for a few seconds, or for
   * another size of the menu.
   */
  showIdle(robotId: string, options?: IdleOptions): void;
  setOptions(options: ViewOptions): void;
  /**
   * The player drags the picture by this many pixels. In the menu that turns the robot; in a match
   * it walks round the robot, away from the chosen camera, until `letGo` or another camera.
   */
  turn(right: number, down: number, player?: Team): void;
  /**
   * Nearer (a factor below 1) or back: to this point of the picture in the menu, else to the robot
   * of the player whose picture is at this point.
   */
  zoom(factor: number, x: number, y: number): void;
  /** Back to the usual look in the menu, or to the chosen camera: true if the match had left it. */
  letGo(player?: Team): boolean;
  /** In a match: the player looks around by hand instead of through the chosen camera. */
  isFree(player?: Team): boolean;
  /** Whose picture is this many pixels from the left edge. */
  playerAt(x: number): Team;
  /** Draws one picture; call it from requestAnimationFrame. */
  render(nowMs: number): void;
  /** The page leaves this picture out, for the good of the match. So the next one is not late. */
  leaveOut(nowMs: number): void;
  /** The window, and 1 rem of the page, in CSS pixels. */
  resize(width: number, height: number, rem: number): void;
  stats(): ViewStats;
  dispose(): void;
}
