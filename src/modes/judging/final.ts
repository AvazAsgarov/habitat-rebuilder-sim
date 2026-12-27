/** What is wrong with the picture in which a match ends. One call is enough for all of a kind. */
import { containerAt } from '../../rules/zones';
import type { PieceState, WorldState } from '../../sim/types';
import { CONTAINER_SPOTS, insideHalf, type Team } from '../../spec/field';
import { pieceHeight, pieceRadius } from '../../spec/pieces';
import { readingOf } from '../../spec/readings';
import type { EndPenaltyId } from '../../spec/rules';
import { isUpright } from '../../rules/support';
import type { Scoreboard } from '../scoreboard';
import type { Violation } from './calls';

export const END_RULES = [
  'P-LOOSE',
  'P-HELD',
  'P-WALL',
  'P-TREE',
] as const satisfies readonly EndPenaltyId[];
/** With less air than this, in metres, nobody can say whether two things touch. */
const HAIR = 0.004;

export function finalViolations(state: WorldState, board: Scoreboard): Violation[] {
  const { time, robots } = state;
  return robots.flatMap(({ team }) =>
    END_RULES.flatMap((rule): Violation[] => {
      const one: Violation = { rule, team, time, until: time };
      const isBroken = board.scores[team]?.items.some((item) => item.rule === rule);
      if (isBroken) return [readingOf({ rule }) ? { ...one, isOpen: true, isOurs: true } : one];
      return isArguable(state, team, rule, board) ? [{ ...one, isOpen: true }] : [];
    }),
  );
}

/** The referee of the simulator lets it pass, and another one might not. */
function isArguable(state: WorldState, team: Team, rule: EndPenaltyId, board: Scoreboard): boolean {
  if (rule === 'P-LOOSE') return false;
  // Nobody has said that a piece in the hand is free in the nursery, or above a stack.
  if (rule === 'P-HELD') return board.held(state, team).length > 0;
  return gaps(state, team, rule).some((gap) => gap < HAIR);
}

/** Metres of air from each piece in the containers to the walls, or to its neighbours. */
function gaps({ pieces }: WorldState, team: Team, rule: 'P-WALL' | 'P-TREE'): number[] {
  return CONTAINER_SPOTS.flatMap((spot, i) => {
    if (spot.team !== team) return [];
    const inside = pieces.filter(
      (piece) => isUpright(piece) && containerAt(piece.position[0], piece.position[2]) === i,
    );
    if (rule === 'P-WALL') return inside.map((piece) => toWall(piece, spot.position));
    return inside.flatMap((one, k) =>
      inside.slice(k + 1).flatMap((other) => {
        const [dx, dz] = [one.position[0] - other.position[0], one.position[2] - other.position[2]];
        const between = Math.hypot(dx, dz) - pieceRadius(one.kind) - pieceRadius(other.kind);
        // Pieces of one stack stand on each other.
        return between < -HAIR ? [] : [between];
      }),
    );
  });
}

/** The walls lean outwards, so a piece touches them with its lower edge. */
function toWall({ kind, position: [x, y, z] }: PieceState, [midX, , midZ]: readonly number[]) {
  const half = insideHalf(y - pieceHeight(kind) / 2);
  const radius = pieceRadius(kind);
  return Math.min(half.x - Math.abs(x - midX!), half.z - Math.abs(z - midZ!)) - radius;
}
