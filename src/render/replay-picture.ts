/** The picture of a replay: light on what the referee looked at, and a camera at the spot. */
import type { Group, InstancedMesh, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { Clip } from '../modes/clips';
import type { Vec3 } from '../shared/math';
import { transformAt } from '../sim/frame';
import type { SceneFrame } from '../sim/types';
import type { Team } from '../spec/field';
import type { Counted } from './effects/index';
import { Eye } from './eye';
import type { Hands } from './hands';
import type { Match } from './match';

import { Spot } from './spot';
import { LookRig } from './spot/look-rig';
import { overviewOf } from './spot/overview';
import { Skins, skinsOf } from './spot/skins';
import { rimsOf } from './spot/solids';
import type { Overview, PlayerView, ReplayCamera } from './types';

export class ReplayPicture {
  /** Somebody asked for the recording. */
  isOpen = false;
  /** Its first picture has come. Until then the match stays on the screen as it is. */
  isOn = false;
  /** Its own eye: the cameras of the match wait where they are until the match goes on. */
  readonly eye: Eye;
  readonly group: Group;
  private readonly spot: Spot;
  /** The camera at the spot of the scene that was opened last, and what it must not go into. */
  private closeUp: LookRig | null = null;
  private skins = new Skins();
  /** The camera goes there together with the first picture of the scene, not before. */
  private isCut = false;

  constructor(view: PlayerView, isCalm: () => boolean, containers: InstancedMesh) {
    this.eye = new Eye(view, isCalm);
    this.spot = new Spot(isCalm, containers);
    this.group = this.spot.group;
  }

  /** A new match, seen by this player. */
  begin({ setup, pieces, robots }: Match, hands: Hands, player: Team): void {
    this.forget();
    this.eye.begin(player, false);
    // Hands on a robot get the same light as the robot.
    const lit = robots.map(({ meshes, team }) => [...meshes, ...hands.of(team)]);
    this.spot.begin({ setup, pieces, robots: lit });
  }

  /** Back to live play. */
  end(): void {
    this.forget();
    this.spot.end();
    this.eye.cameraman.begin();
  }

  /** Another picture has come. */
  show(): void {
    this.isOpen = this.isOn = true;
    if (!this.isCut || !this.closeUp) return;
    this.isCut = false;
    this.spot.end();
    this.eye.cameraman.lookAt(this.closeUp, true);
  }

  /** Both follow this player when the camera is not at the spot. */
  lookAt(clip: Clip, decision: SceneFrame, { pieces, robots }: Match, player: Team): void {
    this.isOpen = this.isCut = true;
    this.eye.team = player;
    const picture = { aspect: this.eye.aspect, covered: this.eye.edges };
    const then = skinsOf(decision, pieces.kinds, robots);
    this.closeUp = this.spot.look(clip, decision, then, () => this.skins, picture);
  }

  lookFrom(camera: ReplayCamera, player: Team): void {
    this.isOpen = true;
    this.isCut = false;
    this.eye.team = player;
    const { cameraman } = this.eye;
    const isFree = (point: Vec3): boolean => this.skins.isFree(point);
    if (camera !== 'spot') cameraman.choose(camera, isFree);
    else if (this.closeUp) cameraman.lookAt(this.closeUp, false, isFree);
  }

  lookOver(place: Overview): void {
    this.isOpen = true;
    this.isCut = false;
    const { extent, angle, isWithRobot } = overviewOf(place);
    if (place !== 'field') this.eye.team = place.team;
    const rig = new LookRig(extent, angle, () => this.skins, isWithRobot);
    this.eye.cameraman.lookAt(rig, !this.isOn, (point) => this.skins.isFree(point));
  }

  mark(clip: Clip | null, { scene }: Match): void {
    if (this.isOn) this.spot.mark(clip, scene);
  }

  /** Call it when the things are at their places. `hasMoved` since the last time. */
  update({ scene, pieces, robots }: Match, hasMoved: boolean, seconds: number): void {
    if (hasMoved) this.skins = skinsOf(scene, pieces.kinds, robots);
    this.spot.update(seconds);
  }

  /** The numbers of the pieces that are too many, or none. */
  count({ scene, pieces: { kinds } }: Match): void {
    const { effects, edges, camera, width, height } = this.eye;
    const { counted, holder, power } = this.spot;
    const pieces = counted.map((i): Counted => {
      const place = transformAt(scene.pieces, i);
      return { at: place.position, rims: rimsOf(kinds[i]!, place) };
    });
    const robot = holder === null ? null : transformAt(scene.robots[holder]!, 0).position;
    effects.count(pieces, robot, edges, camera, width, height, power);
  }

  /** See `Spot.rehearse`. */
  rehearse(): boolean {
    return this.spot.rehearse();
  }

  resize(width: number, height: number, ratio: number, rem: number): void {
    this.eye.resize(width, height, ratio, rem);
    this.spot.resize(width, height, ratio);
  }

  /** On top of the picture that was just drawn. */
  draw(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera): void {
    this.spot.draw(renderer, scene, camera);
    if (!this.isOn) this.spot.end();
  }

  dispose(): void {
    this.eye.dispose();
    this.spot.dispose();
  }

  private forget(): void {
    this.isOpen = this.isOn = this.isCut = false;
    this.closeUp = null;
  }
}
