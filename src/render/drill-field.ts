/** What a drill puts on the field: its marks, and the best run as a ghost. */
import type { Group, PerspectiveCamera, Texture } from 'three';
import type { Mark } from '../modes/drill';
import type { SessionStatus } from '../modes/types';
import type { Track } from '../replay/track';
import type { Vec3 } from '../shared/math';
import { transformAt } from '../sim/frame';
import type { SceneFrame } from '../sim/types';
import type { Team } from '../spec/field';
import { pieceHeight, pieceRadius } from '../spec/pieces';
import type { Measured } from './effects/index';
import type { FrameBlender } from './frames';
import { Ghost } from './ghost';
import { Marks } from './marks';
import type { Match, Own } from './match';
import type { RobotShelf } from './robots/shelf';

const NO_MARKS: readonly Mark[] = [];
/** Half the size of the fingers around the point where they hold a piece. */
const HAND = 0.05;
/** Pieces farther from a rule than this are in another container or on the mat. */
const NEAR = 0.35;

export class DrillField {
  readonly groups: readonly Group[];
  private readonly marks: Marks;
  private readonly ghost = new Ghost();

  constructor(floorShade: Texture) {
    this.marks = new Marks(floorShade);
    this.groups = [this.marks.group, this.ghost.group];
  }

  /** Nothing of the last match stays. */
  begin(team: Team, shelf: RobotShelf): void {
    this.marks.clear();
    this.setGhost(null, team, shelf);
  }

  setGhost(track: Track | null, team: Team, shelf: RobotShelf): void {
    this.ghost.begin(track, team, shelf);
  }

  /**
   * The scene with the ghost as its last robot. It goes the same way to the screen as the others, so
   * that all show the same moment.
   */
  join(scene: SceneFrame, value: number | null): SceneFrame {
    const ghost = this.ghost.poseAt(value);
    return ghost ? { ...scene, robots: [...scene.robots, ghost] } : scene;
  }

  /** The match is over, and the picture belongs to the result. */
  end(): void {
    this.ghost.leave();
  }

  resize(width: number, height: number): void {
    this.marks.resize(width, height);
  }

  update(
    { robots }: Match,
    own: Own | null,
    shown: Pick<FrameBlender<SessionStatus>, 'note' | 'robot'>,
    camera: PerspectiveCamera,
    seconds: number,
  ): void {
    this.marks.update(shown.note?.drill?.marks ?? NO_MARKS, camera, seconds);
    const pose = shown.robot(robots.length);
    if (own && pose.length > 0) this.ghost.update(pose, own.base.position, own.tool, seconds);
  }

  /** The rules on the field, and what their numbers must not cover: pieces close by and the hand. */
  measured({ pieces: { kinds }, scene }: Match, own: Own | null): Measured {
    const { rooms, stakes } = this.marks;
    const place = rooms[0]?.to;
    if (!own || !place) return { rooms: [], stakes, keepClear: [] };
    const near = kinds.flatMap((kind, i) => {
      const { position } = transformAt(scene.pieces, i);
      if (Math.hypot(position[0] - place[0], position[2] - place[2]) > NEAR) return [];
      return [cornersAround(position, pieceRadius(kind), pieceHeight(kind) / 2)];
    });
    return { rooms, stakes, keepClear: [...near, cornersAround(own.tool, HAND, HAND)] };
  }

  dispose(): void {
    this.marks.dispose();
    this.ghost.dispose();
  }
}

/** Corners of an upright box around a middle. */
const cornersAround = ([x, y, z]: Vec3, halfWidth: number, halfHeight: number): Vec3[] =>
  [-1, 1].flatMap((a) =>
    [-1, 1].flatMap((b) =>
      [-1, 1].map((c): Vec3 => [x + a * halfWidth, y + b * halfHeight, z + c * halfWidth]),
    ),
  );
