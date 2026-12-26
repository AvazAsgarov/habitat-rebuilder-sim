/** The picture of a replay: light on what the referee looked at, and a camera at the spot. */
import type { Group, InstancedMesh, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { Clip } from '../modes/clips';
import type { Vec3 } from '../shared/math';
import type { SceneFrame } from '../sim/types';
import type { Cameraman } from './cameraman';
import type { Counted } from './effects/index';
import type { Eye } from './eye';
import type { Match } from './match';

import { transformAt } from './robots/gearing';
import { Spot } from './spot';
import type { LookRig } from './spot/look-rig';
import { Skins, skinsOf } from './spot/skins';
import { rimsOf } from './spot/solids';
import type { Edges, ReplayCamera } from './types';

export class ReplayPicture {
  /** The pictures come from the recording. */
  isOn = false;
  readonly group: Group;
  private readonly spot: Spot;
  /** The camera at the spot of the scene that was opened last, and what it must not go into. */
  private closeUp: LookRig | null = null;
  private skins = new Skins();
  /** The camera goes there together with the first picture of the scene, not before. */
  private isCut = false;

  constructor(isCalm: () => boolean, containers: InstancedMesh) {
    this.spot = new Spot(isCalm, containers);
    this.group = this.spot.group;
  }

  begin({ setup, pieces, robots }: Match): void {
    this.forget();
    this.spot.begin({ setup, pieces, robots: robots.map(({ meshes }) => meshes) });
  }

  /** Back to live play. */
  end(): void {
    this.forget();
    this.spot.end();
  }

  /** Another picture has come. */
  show(cameraman: Cameraman): void {
    this.isOn = true;
    if (!this.isCut || !this.closeUp) return;
    this.isCut = false;
    this.spot.end();
    cameraman.lookAt(this.closeUp, true);
  }

  lookAt(
    clip: Clip,
    decision: SceneFrame,
    { pieces, robots }: Match,
    picture: { readonly aspect: number; readonly covered: Edges },
  ): void {
    this.isOn = this.isCut = true;
    const then = skinsOf(decision, pieces.kinds, robots);
    this.closeUp = this.spot.look(clip, decision, then, () => this.skins, picture);
  }

  lookFrom(camera: ReplayCamera, cameraman: Cameraman): void {
    this.isOn = true;
    this.isCut = false;
    const isFree = (point: Vec3): boolean => this.skins.isFree(point);
    if (camera !== 'spot') cameraman.choose(camera, isFree);
    else if (this.closeUp) cameraman.lookAt(this.closeUp, false, isFree);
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
  count({ effects, edges, camera, width, height }: Eye, { scene, pieces: { kinds } }: Match): void {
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

  resize(width: number, height: number, ratio: number): void {
    this.spot.resize(width, height, ratio);
  }

  /** On top of the picture that was just drawn. */
  draw(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera): void {
    this.spot.draw(renderer, scene, camera);
    if (!this.isOn) this.spot.end();
  }

  dispose(): void {
    this.spot.dispose();
  }

  private forget(): void {
    this.isOn = this.isCut = false;
    this.closeUp = null;
  }
}
