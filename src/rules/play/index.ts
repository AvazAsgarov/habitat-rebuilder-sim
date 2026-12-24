import type { RobotState } from '../../sim/types';
import type { StateView } from '../state-view';
import type { RuleEvent } from '../types';
import { carryRule } from './carry';
import { crossRule } from './cross';
import type { Encounter } from './encounter';
import { hitRule } from './hit';
import { looseRule } from './loose';
import { touchRule } from './touch';
import type { PlayRule } from './types';

/** Every penalty during play. A new one is one file plus one line here. */
const PLAY_RULES = {
  cross: crossRule,
  touch: touchRule,
  carry: carryRule,
  loose: looseRule,
  hit: hitRule,
};

type RuleName = keyof typeof PLAY_RULES;
const NAMES = Object.keys(PLAY_RULES) as RuleName[];

/** What all rules together remember about one robot. */
export type PlayMemory = {
  [Name in RuleName]: ReturnType<(typeof PLAY_RULES)[Name]['start']>;
};

export const startMemory = (): PlayMemory =>
  Object.fromEntries(NAMES.map((name) => [name, PLAY_RULES[name].start()])) as PlayMemory;

/** Shows one robot to every rule. Returns the penalties that count now. */
export function watchRobot(
  view: StateView,
  robot: RobotState,
  memory: PlayMemory,
  encounter: Encounter,
): RuleEvent[] {
  const rules: { readonly [Name in RuleName]: PlayRule<PlayMemory[Name]> } = PLAY_RULES;
  const watch = <Name extends RuleName>(name: Name): RuleEvent | null =>
    rules[name].watch(view, robot, memory[name], encounter);
  return NAMES.map(watch).filter((event) => event !== null);
}
