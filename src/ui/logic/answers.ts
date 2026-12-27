/** The answers to questions that more than one page asks, from the easy one to the hard one. */
import { BOT_SKILLS } from '../../control/bot';
import { LEVELS, PACES } from '../../progress';
import { LEVEL_NAMES, PACE_NAMES, SKILL_NAMES } from './names';

export interface Answer<T extends string> {
  readonly value: T;
  readonly label: string;
}

export const answersOf = <T extends string>(
  values: readonly T[],
  names: Readonly<Record<T, string>>,
): readonly Answer<T>[] => values.map((value) => ({ value, label: names[value] }));

export const HELP_ANSWERS = answersOf(LEVELS, LEVEL_NAMES);
export const SPEED_ANSWERS = answersOf(PACES, PACE_NAMES);
export const BOT_ANSWERS = answersOf(BOT_SKILLS, SKILL_NAMES);
