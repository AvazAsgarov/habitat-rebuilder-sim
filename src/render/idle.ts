/** The scene behind the menu: a match in the middle, and a robot that shows what it can do. */
import { getRobot, type RobotDefinition } from '../robots/index';
import { IDENTITY, type Transform } from '../shared/math';
import { createRandom } from '../shared/random';
import type { PieceStart, SceneFrame, WorldSetup } from '../sim/types';
import { PLAN, rectToWorld, TAPE_WIDTH, type StartPose, type Team } from '../spec/field';
import {
  BLOCK_COUNT,
  CONE_COUNT,
  PIECE_START_GAP,
  pieceHeight,
  pieceRadius,
  type PieceKind,
} from '../spec/pieces';
import { loadOf, momentAt, showcase } from './showcase';
import { piecesFrame, treeAt, TREE_OFFSET } from './stage';

/** In front of its own containers, so that the finished trees are close behind the robot. */
export const IDLE_SPOTS: Readonly<Record<Team, StartPose>> = {
  blue: { x: -0.42, z: -0.72, heading: -0.75 },
  red: { x: 0.42, z: -0.72, heading: -0.75 },
};
/** The floor stays empty this far around the robot, so that it can turn and reach down. */
export const IDLE_ROOM = 0.42;

const TREES: readonly PieceStart[] = [
  ...treeAt('blue', 1, -TREE_OFFSET),
  ...treeAt('blue', 1, TREE_OFFSET),
  ...treeAt('blue', 2, -TREE_OFFSET),
  ...treeAt('red', 0, TREE_OFFSET),
  ...treeAt('red', 2, -TREE_OFFSET),
];

/** Pieces that nobody has fetched yet, spread over the nursery. */
function scatter(kinds: readonly PieceKind[]): PieceStart[] {
  const random = createRandom(2027);
  const area = rectToWorld(PLAN.nursery);
  const spots = Object.values(IDLE_SPOTS);
  const pieces: PieceStart[] = [];
  for (const kind of kinds) {
    const r = pieceRadius(kind);
    const edge = TAPE_WIDTH + r + PIECE_START_GAP;
    for (let tries = 0; tries < 5000; tries++) {
      const x = area.minX + edge + random() * (area.maxX - area.minX - 2 * edge);
      const z = area.minZ + edge + random() * (area.maxZ - area.minZ - edge - r - 0.04);
      const isFree =
        spots.every((spot) => Math.hypot(spot.x - x, spot.z - z) > IDLE_ROOM + r) &&
        pieces.every(
          ({ kind: other, position }) =>
            Math.hypot(position[0] - x, position[2] - z) > pieceRadius(other) + r + PIECE_START_GAP,
        );
      if (!isFree) continue;
      pieces.push({ kind, position: [x, pieceHeight(kind) / 2, z], rotation: IDENTITY });
      break;
    }
  }
  return pieces;
}

const count = (kind: PieceKind): number => TREES.filter((piece) => piece.kind === kind).length;
const LYING = scatter([
  ...Array<PieceKind>(CONE_COUNT - count('cone')).fill('cone'),
  ...Array<PieceKind>(BLOCK_COUNT - count('block')).fill('block'),
]);

export class IdleScene {
  readonly setup: WorldSetup;
  private readonly pose: StartPose;
  private readonly robot: RobotDefinition;
  /** Index of each piece that the robot carries. The others stay where they are. */
  readonly carried: readonly number[];

  constructor(robotId: string, team: Team = 'blue') {
    this.robot = getRobot(robotId);
    this.pose = IDLE_SPOTS[team];
    const taken = { block: 0, cone: 0 };
    this.carried = loadOf(this.robot).map((kind) => {
      const ofKind = LYING.flatMap((piece, i) => (piece.kind === kind ? [i] : []));
      return ofKind[taken[kind]++]!;
    });
    // The order never changes, so a change of the robot leaves the pieces alone.
    this.setup = {
      pieces: [...LYING, ...TREES],
      robots: [{ team, robotId, pose: this.pose }],
    };
  }

  frame(seconds: number): SceneFrame {
    const { robot, load } = showcase(this.robot, this.pose, momentAt(seconds));
    const pieces = this.setup.pieces.map((piece, i) => {
      const place: Transform | undefined = load[this.carried.indexOf(i)];
      return place ? { ...piece, ...place } : piece;
    });
    return { pieces: piecesFrame(pieces), robots: [robot] };
  }
}
