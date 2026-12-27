import type { Team } from '../../spec/field';
import { MAX_LOOSE } from '../../spec/rules';
import { ruleEvent } from '../event';
import { LOOSE_LASTS_SECONDS } from '../limits';
import { looseOn } from '../places';
import type { StateView } from '../state-view';
import type { RuleEvent } from '../types';
import { inOrder, type Arrivals } from './arrivals';
import { hasLasted, notYet, type Lasting } from './lasting';
import type { PlayRule } from './types';

type Memory = { readonly tooMany: Lasting; readonly arrivals: Arrivals };

/** P-FIELD: more than three loose pieces lie on the team's side for a whole second. */
export const looseRule: PlayRule<Memory> = {
  start: () => ({ tooMany: notYet(), arrivals: [] }),
  watch(view, robot, memory, { parties }) {
    const { time } = view.state;
    const now = looseOn(view, robot.team, parties[robot.team].gifts.given);
    const loose = inOrder(memory.arrivals, now, time);
    if (!hasLasted(memory.tooMany, LOOSE_LASTS_SECONDS, time, loose.length > MAX_LOOSE))
      return null;
    return tooManyLoose(view, robot.team, loose);
  },
};

/** At the end nobody waits for the second any more. What was charged already is not charged again. */
export function looseAtTheEnd(
  view: StateView,
  team: Team,
  { tooMany, arrivals }: Memory,
  now: readonly number[],
): RuleEvent[] {
  if (tooMany.settled || now.length <= MAX_LOOSE) return [];
  return [tooManyLoose(view, team, inOrder(structuredClone(arrivals), now, view.state.time))];
}

/** Shows the piece that was one too many. */
const tooManyLoose = (view: StateView, team: Team, loose: readonly number[]): RuleEvent =>
  ruleEvent(view, 'P-FIELD', team, loose, view.piece(loose.at(-1)!).position);
