/** Pieces that others bring to a robot which stands still. */
import type { Team } from '../../spec/field';
import { heldBy } from '../hands';
import type { StateView } from '../state-view';
import { sideAt } from '../zones';

export interface Gifts {
  /** All pieces on the team's side at the last look, or null before the first one. */
  readonly there: readonly number[] | null;
  /** Those that came while its robot stood still. They cost the team nothing. */
  readonly given: readonly number[];
}

export const NO_GIFTS: Gifts = { there: null, given: [] };

const NOTHING: ReadonlySet<number> = new Set();

export function noteGifts(last: Gifts, view: StateView, team: Team, isIdle: boolean): Gifts {
  const there = view.state.pieces
    .filter(({ position: [x, , z] }) => sideAt(x, z) === team)
    .map(({ id }) => id);
  // What the robot takes later is its own, and so is what its own arm brings.
  const taken = last.given.length > 0 ? heldBy(view, team) : NOTHING;
  const isStill = (id: number): boolean => last.given.includes(id) && !taken.has(id);
  const isNew = (id: number): boolean =>
    isIdle && last.there?.includes(id) === false && !view.onRobot[team].has(id);
  return { there, given: there.filter((id) => isStill(id) || isNew(id)) };
}
