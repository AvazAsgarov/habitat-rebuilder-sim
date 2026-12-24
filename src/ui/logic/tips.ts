/** What helps against a penalty, for the places where it happened. */
import type { RuleEvent } from '../../rules/types';
import { BUMPER } from '../../spec/field';
import { RULES, type RuleId } from '../../spec/rules';

/** With its middle this close to the middle of the bumper, in metres, a robot stands on it. */
const ON_BUMPER = 0.3;
const CROSS_IT = 'Cross the bumper straight and with speed.';

export function tipFor(id: RuleId, events: readonly RuleEvent[]): string {
  const there = events.filter(({ at }) => Math.abs(at[2] - BUMPER.centerZ) < ON_BUMPER);
  const isAtBumper = id === 'P-TOUCH' && there.length * 2 > events.length;
  return isAtBumper ? CROSS_IT : RULES[id].tip;
}
