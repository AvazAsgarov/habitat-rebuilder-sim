/** What one player sees: a camera with its cameraman, the line that helps to aim, and the news. */
import { Group, PerspectiveCamera } from 'three';
import { headingOf } from '../shared/math';
import type { Team } from '../spec/field';
import type { PieceKind } from '../spec/pieces';
import { AimGuide } from './aim';
import { Cameraman } from './cameraman';
import { USUAL_EDGES, type CameraPose } from './cameras';
import { Effects } from './effects/index';
import { Inset, type Box } from './inset';
import { LAYERS } from './layers';
import { aimAt } from './lens';
import type { Own } from './match';
import { aimOf } from './reach';
import type { PlayerView } from './types';

export class Eye {
  readonly camera = new PerspectiveCamera(45, 1, 0.05, 45);
  readonly cameraman: Cameraman;
  readonly effects: Effects;
  readonly aim = new AimGuide();
  /** Hand and container from nearby, while the robot stands before them. */
  readonly inset: Inset;
  /** What nobody else sees: it shows only while the picture of this eye is drawn. */
  readonly group = new Group();
  team: Team = 'blue';
  /** What the match display hides. */
  edges = USUAL_EDGES;
  /** The match runs, and somebody drives. */
  private isDriving = false;
  /** Size of the picture in CSS pixels, and how many real ones each of them has. */
  width = 1;
  height = 1;
  private ratio = 1;

  constructor(
    private view: PlayerView,
    isCalm: () => boolean,
  ) {
    this.camera.layers.enable(LAYERS.scenery);
    this.cameraman = new Cameraman(view.camera, isCalm);
    this.effects = new Effects(isCalm);
    this.inset = new Inset(isCalm);
    this.group.add(this.aim.group, this.effects.group);
    this.group.visible = false;
    this.showAim(false);
  }

  /** A new match for the player of this team. `isDuel`: the others are people as well. */
  begin(team: Team, isDuel: boolean): void {
    this.team = team;
    this.effects.reset(team, isDuel);
    this.cameraman.begin();
    this.inset.close();
  }

  setView(view: PlayerView): void {
    if (view.camera !== this.view.camera) this.cameraman.choose(view.camera);
    this.view = view;
  }

  get aspect(): number {
    return this.width / this.height;
  }

  resize(width: number, height: number, ratio: number, rem: number): void {
    [this.width, this.height, this.ratio] = [width, height, ratio];
    this.effects.resize(rem);
    this.aim.resize(width * ratio, height * ratio);
  }

  /** For the small picture, after the large one: the line of the hand is as wide in both. */
  drawInset({ width, height }: Box, draw: (camera: PerspectiveCamera) => void): void {
    const { aim, ratio } = this;
    this.effects.hideSigns();
    aim.resize(width * ratio, height * ratio);
    draw(this.inset.camera);
    aim.resize(this.width * ratio, this.height * ratio);
  }

  placeAim(
    { model, base, tool }: Own,
    kinds: readonly PieceKind[],
    poses: Float32Array,
    dt: number,
  ): void {
    this.aim.place(aimOf(model.reach, base, tool, kinds, poses), dt);
  }

  /** The ring is there only for somebody who drives. */
  showAim(isDriving: boolean): void {
    this.isDriving = isDriving;
    this.aim.group.visible = isDriving && this.view.aimGuide;
  }

  follow({ model, base, tool }: Own, dt: number): void {
    const subject = {
      team: model.team,
      robot: base.position,
      heading: headingOf(base.rotation),
      tool,
      aspect: this.aspect,
      covered: this.edges,
    };
    this.look(this.cameraman.update(subject, dt));
    this.inset.update(subject, this.isDriving && this.cameraman.isAt('driver'), dt);
  }

  look(pose: CameraPose): void {
    aimAt(this.camera, pose, this.aspect);
  }

  dispose(): void {
    this.aim.dispose();
    this.effects.dispose();
  }
}
