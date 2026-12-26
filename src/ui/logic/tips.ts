/** What helps against a penalty, for the places where it happened. */
import type { RuleEvent } from '../../rules/types';
import { BUMPER } from '../../spec/field';
import { RULES, wordsFor, type RuleId } from '../../spec/rules';

/** With its middle this close to the middle of the bumper, in metres, a robot stands on it. */
const NEAR_BUMPER = 0.3;
const CROSS_IT = 'Cross the bumper straight and with speed.';

export function tipFor(id: RuleId, events: readonly RuleEvent[]): string {
  const mostly = (is: (event: RuleEvent) => boolean): boolean =>
    events.filter(is).length * 2 > events.length;
  const isStuck = ({ at }: RuleEvent): boolean => Math.abs(at[2] - BUMPER.centerZ) < NEAR_BUMPER;
  if (id === 'P-TOUCH' && mostly(isStuck)) return CROSS_IT;
  return mostly(({ onBumper }) => onBumper === true)
    ? wordsFor({ rule: id, onBumper: true }).tip
    : RULES[id].tip;
}
