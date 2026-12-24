/** Reads from the field what is already built, and what can be done next. */
import { containerAt } from '../../rules/zones';
import { isUpright } from '../../rules/support';
import type { Vec2 } from '../../shared/math';
import type { PieceState } from '../../sim/types';
import { CONTAINER } from '../../spec/field';
import { pieceHeight, type PieceKind } from '../../spec/pieces';
import { treePlaces, type TreePlace } from '../autopilot/places';
import type { Player } from '../autopilot/player';
import { beside, inHand } from '../autopilot/sight';
import type { Trip } from '../autopilot/trips';

/** One trip of the robot's recipe for one place. */
export interface Job {
  /** Position in the list of all places for a tree. */
  readonly place: number;
  readonly trip: Trip;
  /** Where the hand has to come down. */
  readonly spot: Vec2;
}

const TREE: readonly PieceKind[] = ['block', 'block', 'cone'];
/** A piece of the tree stands this close to where it should, in metres. */
const IN_PLACE = 0.05;
const LEVEL = 0.008;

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

/** What can be done now, the trees that need the least first. */
export function openJobs(player: Player, trips: readonly Trip[]): Job[] {
  const held = inHand(player);
  const places = treePlaces(player.team);
  const built = places.map((place) => {
    const content = contentOf(player, held, place.container);
    const isMessy = content.some((piece) => !isUpright(piece));
    return isMessy ? null : builtAt(content, place);
  });
  return trips
    .map((trip, i) => ({
      trip,
      before: trips.slice(0, i).reduce((sum, { takes }) => sum + takes.length, 0),
    }))
    .reverse()
    .flatMap(({ trip, before }) =>
      places.flatMap((place, i): Job[] => {
        const here = built[i];
        if (here?.length !== before) return [];
        // What stands there already shows the spot better than any plan.
        const { position } = here.at(-1) ?? { position: [place.x, 0, place.z] };
        return [{ place: i, trip, spot: [position[0]!, position[2]!] }];
      }),
    );
}

/** The load is what this trip takes first. */
export function fits(load: readonly PieceState[], { takes }: Trip): boolean {
  const kinds = (list: readonly { kind: PieceKind }[]) => list.filter((one) => one.kind === 'cone');
  const taken = takes.slice(0, load.length);
  return taken.length === load.length && kinds(taken).length === kinds(load).length;
}
