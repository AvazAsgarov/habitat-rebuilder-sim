/** Which pieces on the floor are worth the way. */
import { sideAt } from '../../rules/zones';
import type { PieceState } from '../../sim/types';
import type { Player } from '../autopilot/player';
import { beside, canBeTaken, lyingAround } from '../autopilot/sight';
import { towards } from './ideas';
import { rivalNear } from './rival';

/** A loose piece on the own side costs 50 points at the end: taking it is worth a detour. */
const CLEANING = 8;
/** Seconds that it would rather drive than try again what has just not worked. */
export const MISSED = 10;
/** The other robot is about to take a piece this close to its hand, in metres. */
const THEIRS = 0.3;
const TAKEN = 6;
/** Seconds for each metre deeper in the nursery: from there the next ways are longer, too. */
const DEEP = 0.7;
const LANE = 1;
/** Pieces that it thinks about, the nearest ones. */
const CHOICE = 9;

export interface Wanted {
  readonly piece: PieceState;
  /** Seconds that make it worse than others, negative for a better one. */
  readonly extra: number;
}

/** Pieces of one kind, the most promising first. */
export function piecesWorthTaking(
  player: Player,
  kind: PieceState['kind'],
  /** Pieces that it has just tried to take. */
  missed: ReadonlySet<number>,
): Wanted[] {
  const { state, team, stand } = player;
  const [handX, , handZ] = rivalNear(player, Infinity)?.robot.toolPoint ?? [Infinity, 0, 0];
  return lyingAround(state)
    .filter((piece) => piece.kind === kind && canBeTaken(piece))
    .map((piece) => {
      const [x, , z] = piece.position;
      const isLoose = sideAt(x, z) === team;
      let extra = isLoose ? -CLEANING : DEEP * Math.max(0, LANE - towards(team) * x);
      if (missed.has(piece.id)) extra += MISSED;
      if (Math.hypot(x - handX, z - handZ) < THEIRS) extra += TAKEN;
      return { piece, extra, far: extra + beside(piece, stand.x, stand.z) };
    })
    .sort((a, b) => a.far - b.far)
    .slice(0, CHOICE);
}
