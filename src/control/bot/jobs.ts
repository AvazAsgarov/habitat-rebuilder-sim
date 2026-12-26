/** Reads from the field what is already built, and what can be added to it. */
import { heldBy } from '../../rules/hands';
import { StateView } from '../../rules/state-view';
import { containerAt } from '../../rules/zones';
import { isUpright } from '../../rules/support';
import type { Vec2 } from '../../shared/math';
import type { PieceState } from '../../sim/types';
import { CONTAINER } from '../../spec/field';
import { pieceHeight } from '../../spec/pieces';
import { MAX_CARRIED } from '../../spec/rules';
import { treePlaces, type TreePlace } from '../autopilot/places';
import type { Player } from '../autopilot/player';
import { beside, inHand } from '../autopilot/sight';
import { canTopOut, TREE, type Stack } from './stacks';

/** Something to set down in one go: the pieces of a tree from one height to another. */
export interface Job {
  /** Position in the list of all places for a tree. */
  readonly place: number;
  /** Where the hand has to come down. */
  readonly spot: Vec2;
  /** Pieces of the tree that stand there before and after. */
  readonly from: number;
  readonly to: number;
}

export const stackOf = ({ from, to }: Pick<Job, 'from' | 'to'>): Stack => TREE.slice(from, to);

/** A piece of the tree stands this close to where it should, in metres. */
const IN_PLACE = 0.05;
const LEVEL = 0.008;
/**
 * Two trees in one container have 3 cm of air between them, and the fingers need half of it. Whoever
 * may miss by more than this, in metres, would knock over the first tree.
 */
const AIMS_WELL = 0.01;

/** The pieces in a container that nobody holds. */
function contentOf({ state }: Player, held: ReadonlySet<number>, container: number): PieceState[] {
  return state.pieces.filter(
    ({ id, position: [x, , z] }) => !held.has(id) && containerAt(x, z) === container,
  );
}

/** The part of a tree that stands at a place, from the bottom up, or null when it is a mess. */
function builtAt(content: readonly PieceState[], place: TreePlace): PieceState[] | null {
  const here = content
    .filter((piece) => beside(piece, place.x, place.z) < IN_PLACE)
    .sort((a, b) => a.position[1] - b.position[1]);
  let height = CONTAINER.floor;
  const stands = here.every((piece, i) => {
    const base = piece.position[1] - pieceHeight(piece.kind) / 2;
    const fits = piece.kind === TREE[i] && isUpright(piece) && Math.abs(base - height) < LEVEL;
    height += pieceHeight(piece.kind);
    return fits;
  });
  return stands ? here : null;
}

/** Everything that can be added with this load in the hand, the easiest place first. */
export function openJobs(player: Player, load: Stack): Job[] {
  const { robot, options, state, team } = player;
  // A piece that lies on the frame counts as carried, too.
  const carried = heldBy(new StateView(state), team).size - load.length;
  const capacity = Math.min(robot.capacity, MAX_CARRIED - Math.max(0, carried));
  const held = inHand(player);
  const highest = canTopOut(robot) ? TREE.length : TREE.length - 1;
  return (player.options.places ?? treePlaces(player.team)).flatMap((place, i) => {
    const content = contentOf(player, held, place.container);
    const here = content.every(isUpright) && builtAt(content, place);
    if (!here || here.length >= highest) return [];
    if (here.length < content.length && options.aim > AIMS_WELL) return [];
    const from = here.length;
    // What stands there already shows the spot better than any plan.
    const { position } = here.at(-1) ?? { position: [place.x, 0, place.z] };
    const spot: Vec2 = [position[0]!, position[2]!];
    return TREE.slice(from, from + Math.max(capacity, load.length))
      .map((_, k): Job => ({ place: i, spot, from, to: from + k + 1 }))
      .filter((job) => endsWith(stackOf(job), load));
  });
}

/** More pieces can still come in below the load. */
const endsWith = (stack: Stack, load: Stack): boolean =>
  load.length <= stack.length &&
  load.every((kind, i) => kind === stack[stack.length - load.length + i]);
