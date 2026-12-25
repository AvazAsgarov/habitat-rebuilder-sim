/** Where everything stands at the start: a finished tree, and beside its container the next one. */
import { add, IDENTITY, type Vec2, type Vec3 } from '../../shared/math';
import type { PieceStart, WorldSetup } from '../../sim/types';
import { CONTAINER, CONTAINER_SPOTS, insideHalf, type Team } from '../../spec/field';
import { BLOCK, pieceHeight, type PieceKind } from '../../spec/pieces';
import { degrees } from '../../spec/units';
import type { SetupOptions } from '../types';

/**
 * The robot starts this far before the middle of the container and looks aside, at the blocks. If it
 * looked straight ahead, its arm would hide the container and the tree from the camera behind it.
 */
const ROBOT_BEFORE = 0.94;
const LOOKS_ASIDE = degrees(40);

/**
 * The loose pieces, seen from the container: `aside` counts towards the free end, `before` towards
 * the drivers. The way from the robot to the container stays free. More than three pieces would
 * cost points, because they lie on the team's own side.
 */
const LOOSE: readonly { kind: PieceKind; aside: number; before: number }[] = [
  { kind: 'block', aside: -0.4, before: 0.66 },
  { kind: 'block', aside: -0.46, before: 0.98 },
  { kind: 'cone', aside: 0.46, before: 0.86 },
];

/** The first three pieces are the tree that stands there from the start. */
export const STANDING: readonly number[] = [0, 1, 2];
/** The others belong to the tree that the student builds. */
export const LOOSE_PIECES: readonly number[] = LOOSE.map((_, i) => STANDING.length + i);

export interface Layout {
  /** Position in CONTAINER_SPOTS. */
  readonly container: number;
  /** The end of the container that is free: 1 on the right, -1 on the left. */
  readonly freeEnd: 1 | -1;
  /** The middle of the tree that stands there. */
  readonly tree: Vec2;
  /** The spot for the next tree with the same room on all four sides. */
  readonly best: Vec2;
}

/** The second container from the outer wall: from there a robot reaches all pieces easily. */
const containerOf = (team: Team): number =>
  CONTAINER_SPOTS.findIndex(
    (spot) => spot.team === team && spot.index === (team === 'blue' ? 1 : 2),
  );

/** The seed decides on which end the tree stands, so that a student learns to aim at both. */
export function layoutOf({ team, seed }: Pick<SetupOptions, 'team' | 'seed'>): Layout {
  const container = containerOf(team);
  const freeEnd = seed % 2 === 0 ? 1 : -1;
  const [x, , z] = CONTAINER_SPOTS[container]!.position;
  const inside = insideHalf(CONTAINER.floor);
  // A tree in the middle of the short way has this much room in front and behind.
  const room = inside.z - BLOCK.radius;
  const best = inside.x - room - BLOCK.radius;
  const tree = best - room - 2 * BLOCK.radius;
  return { container, freeEnd, tree: [x + freeEnd * tree, z], best: [x + freeEnd * best, z] };
}

export function precisionSetup(options: SetupOptions): WorldSetup {
  const { container, freeEnd, tree } = layoutOf(options);
  const middle = CONTAINER_SPOTS[container]!.position;
  const loose = LOOSE.map(({ kind, aside, before }) =>
    standing(kind, add(middle, [freeEnd * aside, 0, before])),
  );
  const heading = Math.PI / 2 + freeEnd * LOOKS_ASIDE;
  const pose = { x: middle[0], z: middle[2] + ROBOT_BEFORE, heading };
  return {
    pieces: [...treeAt([tree[0], CONTAINER.floor, tree[1]]), ...loose],
    robots: [{ team: options.team, robotId: options.robotId, pose }],
  };
}

const standing = (kind: PieceKind, base: Vec3): PieceStart => ({
  kind,
  position: add(base, [0, pieceHeight(kind) / 2, 0]),
  rotation: IDENTITY,
});

function treeAt(base: Vec3): PieceStart[] {
  let height = 0;
  return (['block', 'block', 'cone'] as const).map((kind) => {
    const piece = standing(kind, add(base, [0, height, 0]));
    height += pieceHeight(kind);
    return piece;
  });
}
