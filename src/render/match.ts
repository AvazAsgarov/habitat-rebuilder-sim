/** What stands on the field in one match: the pieces and the robots, at the places of one picture. */
import type { Object3D } from 'three';
import type { SessionStatus } from '../modes/types';
import type { Transform, Vec3 } from '../shared/math';
import type { SceneFrame, WorldSetup } from '../sim/types';
import type { Team } from '../spec/field';
import type { Standing } from './effects/index';
import type { FrameBlender } from './frames';
import type { Pieces } from './pieces';
import type { RobotModel } from './robots/model';

/** A robot of a player as it stands now. */
export interface Own {
  readonly model: RobotModel;
  readonly base: Transform;
  /** The point between its fingers. */
  readonly tool: Vec3;
}

export class Match {
  readonly meshes: readonly Object3D[];

  constructor(
    readonly setup: WorldSetup,
    readonly pieces: Pieces,
    readonly robots: readonly RobotModel[],
    /** The picture that is shown now. */
    private readonly shown: Pick<FrameBlender, 'ready' | 'pieces' | 'dents' | 'robot'>,
  ) {
    this.meshes = [...pieces.meshes, ...robots.flatMap(({ meshes }) => meshes)];
  }

  /** Puts everything to its place in the picture. */
  place(): void {
    const { pieces, robots, shown } = this;
    pieces.place(shown.pieces, shown.dents);
    robots.forEach((model, i) => model.place(shown.robot(i)));
  }

  /** Nothing is there before the first picture has come. */
  show(isSeen: boolean): void {
    for (const mesh of this.pieces.meshes) mesh.visible = isSeen;
    for (const model of this.robots) model.show(isSeen);
  }

  /** What hard hits have broken so far. */
  damage(damage: SessionStatus['damage']): void {
    for (const model of this.robots) model.broken = damage?.[model.team]?.broken ?? [];
  }

  /** The robot of this team, or null as long as there is no picture. */
  own(team: Team): Own | null {
    const i = this.robots.findIndex((model) => model.team === team);
    const model = this.robots[i];
    if (!model || !this.shown.ready) return null;
    const values = this.shown.robot(i);
    return { model, base: model.frameIn(values), tool: model.toolIn(values) };
  }

  get standings(): readonly Standing[] {
    const { robots, shown } = this;
    if (!shown.ready) return [];
    return robots.map((model, i) => ({
      team: model.team,
      at: model.frameIn(shown.robot(i)).position,
    }));
  }

  /** The picture of now, without a ghost. */
  get scene(): SceneFrame {
    const { shown } = this;
    return { pieces: shown.pieces, robots: this.robots.map((_, i) => shown.robot(i)) };
  }
}
