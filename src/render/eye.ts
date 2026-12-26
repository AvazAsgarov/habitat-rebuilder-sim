/** What one player sees: a camera with its cameraman, the line that helps to aim, and the news. */
import { Group, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { headingOf } from '../shared/math';
import type { Team } from '../spec/field';
import type { PieceKind } from '../spec/pieces';
import { AimGuide } from './aim';
import { Cameraman } from './cameraman';
import { USUAL_EDGES, type CameraPose } from './cameras';
import { Effects } from './effects/index';
import type { Own } from './match';
import { aimOf } from './reach';
import type { PlayerView } from './types';

export class Eye {
  readonly camera = new PerspectiveCamera(45, 1, 0.05, 45);
  readonly cameraman: Cameraman;
  readonly effects: Effects;
  readonly aim = new AimGuide();
  /** What nobody else sees: it shows only while the picture of this eye is drawn. */
  readonly group = new Group();
  team: Team = 'blue';
  /** What the match display hides. */
  edges = USUAL_EDGES;
  /** Size of the picture in CSS pixels. */
  width = 1;
  height = 1;

  constructor(
    private view: PlayerView,
    isCalm: () => boolean,
  ) {
    this.cameraman = new Cameraman(view.camera, isCalm);
    this.effects = new Effects(isCalm);
    this.group.add(this.aim.group, this.effects.group);
    this.group.visible = false;
    this.showAim(false);
  }

  /** A new match for the player of this team. `isDuel`: the others are people as well. */
  begin(team: Team, isDuel: boolean): void {
    this.team = team;
    this.effects.reset(team, isDuel);
    this.cameraman.begin();
  }

  setView(view: PlayerView): void {
    if (view.camera !== this.view.camera) this.cameraman.choose(view.camera);
    this.view = view;
  }

  get aspect(): number {
    return this.width / this.height;
  }

  /** In CSS pixels, and how many real ones each of them has. */
  resize(width: number, height: number, ratio: number): void {
    [this.width, this.height] = [width, height];
    this.aim.resize(width * ratio, height * ratio);
  }

  placeAim({ model, base, tool }: Own, kinds: readonly PieceKind[], poses: Float32Array): void {
    this.aim.place(aimOf(model.reach, base, tool, kinds, poses));
  }

  /** The ring is there only for somebody who drives. */
  showAim(isDriving: boolean): void {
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
  }

  look(pose: CameraPose): void {
    const { camera } = this;
    camera.position.set(...pose.position);
    turn.lookAt(camera.position, front.set(...pose.target), above.set(...pose.up));
    camera.quaternion.setFromRotationMatrix(turn);
    camera.fov = (pose.fov * 180) / Math.PI;
    camera.aspect = this.aspect;
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8]! -= pose.shift[0];
    camera.projectionMatrix.elements[9]! -= pose.shift[1];
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
  }

  dispose(): void {
    this.aim.dispose();
    this.effects.dispose();
  }
}

const front = new Vector3();
const above = new Vector3();
const turn = new Matrix4();
