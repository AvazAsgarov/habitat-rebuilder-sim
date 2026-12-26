/** Which pieces on the floor are worth the way. */
import { grow, sideAt } from '../../rules/zones';
import type { PieceState } from '../../sim/types';
import { insideRect, PLAN, rectToWorld } from '../../spec/field';
import { BLOCK, type PieceKind } from '../../spec/pieces';
import type { Vec2 } from '../../shared/math';
import type { Player } from '../autopilot/player';
import { beside, canBeTaken, lyingAround } from '../autopilot/sight';
import { isFallen } from './fallen';
import { towards } from './steps';

/** Seconds for each metre deeper in the nursery: from there the next ways are longer, too. */
const DEEP = 0.7;
const LANE = 1;
/** Pieces that it thinks about, the nearest ones, as long as there is a way to one of them. */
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
  if (isLoose(player, piece)) return 0;
  return DEEP * Math.max(0, LANE - towards(player.team) * piece.position[0]);
}

/** Pieces of one kind that fit into a stack, the nearest ones first. */
export function piecesFor(player: Player, kind: PieceKind, isLost = false): PieceState[] {
  const { state, stand } = player;
  const far = new Map(
    lyingAround(state)
      .filter((piece) => piece.kind === kind && canBeTaken(piece))
      .map((piece) => [piece, beside(piece, stand.x, stand.z) + lossWith(player, piece)]),
  );
  const sorted = [...far.keys()].sort((a, b) => far.get(a)! - far.get(b)!);
  return isLost ? sorted : sorted.slice(0, CHOICE);
}

/** The nursery without its edge: from here a piece hardly rolls out. In metres. */
const NURSERY = grow(rectToWorld(PLAN.nursery), -0.12);
/** Air around a piece that it puts back, in metres. */
const AIR = 0.05;
const DEPTHS = [0, 0.12, 0.24];
const ROWS = 9;

/** Free spots in the nursery close to the own side. */
export function freeSpots({ state, team }: Player): Vec2[] {
  const around = lyingAround(state);
  const { minZ, maxZ, maxX } = NURSERY;
  return DEPTHS.flatMap((depth) =>
    Array.from({ length: ROWS }, (_, i): Vec2 => [
      towards(team) * (maxX - depth),
      minZ + (i / (ROWS - 1)) * (maxZ - minZ),
    ]),
  ).filter(([x, z]) => around.every((piece) => beside(piece, x, z) > 2 * BLOCK.radius + AIR));
}

/** What falls out of the hand now stays in the nursery, also from up where the robot carries it. */
export const isDeepInNursery = ({ own: { toolPoint } }: Player): boolean =>
  insideRect(NURSERY, toolPoint[0], toolPoint[2]);
