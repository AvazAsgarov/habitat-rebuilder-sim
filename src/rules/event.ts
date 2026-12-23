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
