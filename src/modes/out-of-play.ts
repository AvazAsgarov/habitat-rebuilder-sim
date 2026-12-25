/** Why no robot of a team can fetch a piece any more. A drill ends then: nobody waits for nothing. */
import { isUpright } from '../rules/support';
import { sideAt } from '../rules/zones';
import type { PieceState } from '../sim/types';
import { CONTAINER, CONTAINER_SPOTS, otherTeam, type Team } from '../spec/field';

/** Behind this line a piece lies in a container or between two of them. */
const CONTAINERS_FRONT = CONTAINER_SPOTS[0]!.position[2] + CONTAINER.topWidth / 2;

/** For a piece that rests outside the hand. Null when the robot can still take it. */
export function outOfPlay(piece: PieceState, team: Team): string | null {
  const [x, , z] = piece.position;
  if (!isUpright(piece)) return `A ${piece.kind} fell over. No robot can pick it up.`;
  if (z < CONTAINERS_FRONT || sideAt(x, z) === otherTeam(team)) {
    return `A ${piece.kind} is out of reach.`;
  }
  return null;
}
