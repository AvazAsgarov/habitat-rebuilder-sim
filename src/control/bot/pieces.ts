/** Which pieces on the floor are worth the way. */
import { sideAt } from '../../rules/zones';
import type { PieceState } from '../../sim/types';
import { PLAN, rectToWorld } from '../../spec/field';
import { BLOCK, type PieceKind } from '../../spec/pieces';
import type { Vec2 } from '../../shared/math';
import type { Player } from '../autopilot/player';
import { beside, canBeTaken, lyingAround } from '../autopilot/sight';
import { isFallen } from './fallen';
import { rivalNear } from './rival';
import { towards } from './steps';

/** The other robot is about to take a piece this close to its hand, in metres. */
const THEIRS = 0.3;
const TAKEN = 6;
/** Seconds for each metre deeper in the nursery: from there the next ways are longer, too. */
const DEEP = 0.7;
const LANE = 1;
/** Pieces that it thinks about, the nearest ones. */
const CHOICE = 9;

export const isLoose = ({ team }: Player, { position: [x, , z] }: PieceState): boolean =>
  sideAt(x, z) === team;

/** Pieces on the own side that a hand can take, standing or fallen. */
export const looseOnes = (player: Player): PieceState[] =>
  lyingAround(player.state).filter(
    (piece) => isLoose(player, piece) && (canBeTaken(piece) || isFallen(piece)),
  );

/** Seconds of detour that it would rather drive than take this piece and not another one. */
export function lossWith(player: Player, piece: PieceState): number {
  const [x, , z] = piece.position;
  const [handX, , handZ] = rivalNear(player, Infinity)?.robot.toolPoint ?? [Infinity, 0, 0];
  const deep = isLoose(player, piece) ? 0 : Math.max(0, LANE - towards(player.team) * x);
  return DEEP * deep + (Math.hypot(x - handX, z - handZ) < THEIRS ? TAKEN : 0);
}

/** Pieces of one kind that fit into a stack, the nearest ones. */
export function piecesFor(player: Player, kind: PieceKind): PieceState[] {
  const { state, stand } = player;
  const far = new Map(
    lyingAround(state)
      .filter((piece) => piece.kind === kind && canBeTaken(piece))
      .map((piece) => [piece, beside(piece, stand.x, stand.z) + lossWith(player, piece)]),
  );
  return [...far.keys()].sort((a, b) => far.get(a)! - far.get(b)!).slice(0, CHOICE);
}

const NURSERY = rectToWorld(PLAN.nursery);
/** Air around a piece that it puts back into the nursery, and to the edge, in metres. */
const AIR = 0.05;
const FROM_EDGE = 0.12;
const DEPTHS = [0, 0.12, 0.24];
const ROWS = 9;

/** Free spots in the nursery close to the own side. */
export function freeSpots({ state, team }: Player): Vec2[] {
  const around = lyingAround(state);
  const [top, bottom] = [NURSERY.minZ + FROM_EDGE, NURSERY.maxZ - FROM_EDGE];
  return DEPTHS.flatMap((depth) =>
    Array.from({ length: ROWS }, (_, i): Vec2 => [
      towards(team) * (NURSERY.maxX - FROM_EDGE - depth),
      top + (i / (ROWS - 1)) * (bottom - top),
    ]),
  ).filter(([x, z]) => around.every((piece) => beside(piece, x, z) > 2 * BLOCK.radius + AIR));
}
