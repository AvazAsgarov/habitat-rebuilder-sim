/** The robot behind the menu: its show, and how it lies in the player's hand. */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { STRIDE } from '../sim/frame';
import type { SceneFrame, WorldSetup } from '../sim/types';
import { idlePose, type CameraPose } from './cameras';
import { IdleScene } from './idle';
import type { Match } from './match';
import { MenuHand } from './menu-hand';
import { MENU, NARROW_MENU } from './menu-view';
import { Outline } from './outline';
import { boxAround } from './robots/model';
import { PIECE_BOXES } from './spot/skins';
import type { IdleOptions } from './types';

/** The robot goes on with its show this many seconds after the player let go of it. */
const ADMIRE = 3;
/** Metres between the camera and the robot: from closer by the picture cuts it open. */
const ROBOT_AIR = 0.07;

export class MenuShow {
  private scene: IdleScene | null = null;
  private options: IdleOptions = {};
  private readonly hand = new MenuHand();
  private readonly outline = new Outline(ROBOT_AIR);
  /** Time of the show in seconds, and how fast it runs now. */
  private time = 0;
  private pace = 1;
  private untouched = ADMIRE;

  constructor(private readonly isCalm: () => boolean) {}

  get isOn(): boolean {
    return this.scene !== null;
  }

  begin(robotId: string, options: IdleOptions): WorldSetup {
    this.hand.meet(robotId);
    this.scene = new IdleScene(robotId, options.team);
    this.options = options;
    return this.scene.setup;
  }

  end(): void {
    this.hand.meet(null);
    this.scene = null;
  }

  /** The robot and its load at this second of the show. */
  frame(seconds: number): SceneFrame {
    return this.scene!.frame(seconds);
  }

  /** Goes on, and returns the second of the show. It waits while the player looks from close by. */
  run(dt: number): number {
    if (this.options.calm ?? this.isCalm()) return 0;
    this.untouched += dt;
    const pace = this.untouched < ADMIRE || this.hand.isNear ? 0 : 1;
    this.pace += (pace - this.pace) * Math.min(1, dt * 5);
    this.time += dt * this.pace;
    return this.time;
  }

  camera(match: Match, seconds: number, width: number, height: number, dt: number): CameraPose {
    const usual = width > NARROW_MENU.width ? MENU : NARROW_MENU;
    const { covered = usual, team } = this.options;
    const menu = idlePose(seconds, width / height, covered, team);
    this.wrap(match);
    return this.hand.update(menu, dt, this.outline);
  }

  /** Shares of the height of the picture, to the right and down. */
  turn(right: number, down: number): void {
    this.untouched = 0;
    this.hand.turn(right, down);
  }

  /** `at` is under the pointer, from -1 to 1 in both directions. */
  zoom(factor: number, at: readonly [number, number], aspect: number): void {
    this.untouched = 0;
    this.hand.zoom(factor, at, aspect);
  }

  letGo(): void {
    this.hand.letGo();
  }

  /** The outline of the robot and of what it carries, as they are drawn now. */
  private wrap({ robots, pieces: { kinds }, scene }: Match): void {
    const { outline } = this;
    outline.clear();
    for (const { geometry, matrix } of robots.flatMap(({ meshes }) => meshes)) {
      outline.addBox(boxAround(geometry), matrix);
    }
    for (const i of this.scene!.carried) {
      place.fromArray(scene.pieces, i * STRIDE);
      turn.fromArray(scene.pieces, i * STRIDE + 3);
      outline.addBox(PIECE_BOXES[kinds[i]!], frame.compose(place, turn, ONE));
    }
  }
}

const ONE = new Vector3(1, 1, 1);
const place = new Vector3();
const turn = new Quaternion();
const frame = new Matrix4();
