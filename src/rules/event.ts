/** What the referee counts becomes an entry: which rule, who, when, where and which pieces. */
import type { Vec3 } from '../shared/math';
import type { Team } from '../spec/field';
import { RULES, type RuleId } from '../spec/rules';
import type { StateView } from './state-view';
import type { RuleEvent } from './types';

export function ruleEvent(
  view: StateView,
  rule: RuleId,
  team: Team,
  pieces: readonly number[],
  at: Vec3 = view.piece(pieces[0]!).position,
): RuleEvent {
  return { rule, team, points: RULES[rule].points, time: view.state.time, pieces, at };
}

/**
 * Interfering on purpose means disqualification. Nobody can read intent from positions, but after
 * the second hit a real referee might not believe in bad luck any more.
 */
export const mightDisqualify = ({ rule, count = 1 }: Pick<RuleEvent, 'rule' | 'count'>): boolean =>
  rule === 'P-HIT' && count > 1;
