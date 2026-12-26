/** The matches that a student judges, one after the other. */
import type { BotSkill } from '../../control/bot/types';
import type { Team } from '../../spec/field';
import type { RuleId } from '../../spec/rules';

/** One bot, and what it does wrong on purpose. */
export interface CarelessTeam {
  readonly robotId: string;
  readonly careless: readonly RuleId[];
}

export interface JudgedMatch extends Readonly<Record<Team, CarelessTeam>> {
  readonly seed: number;
  readonly skill: BotSkill;
}

const bot = (robotId: string, ...careless: RuleId[]): CarelessTeam => ({ robotId, careless });

/**
 * From a quiet one to one with everything in it. The seeds are chosen so that there is much to call:
 * `npm run measure:judged` shows it.
 */
export const MATCHES: readonly JudgedMatch[] = [
  {
    seed: 3,
    skill: 'regular',
    blue: bot('class-bot-plus', 'P-CROSS', 'P-TOUCH'),
    red: bot('tree-lifter', 'P-TOUCH', 'P-CROSS', 'P-LOOSE'),
  },
  {
    seed: 6,
    skill: 'champion',
    blue: bot('roller-tube', 'P-CARRY', 'P-CROSS', 'P-TREE'),
    red: bot('class-bot-plus', 'P-CROSS', 'P-TOUCH'),
  },
  {
    seed: 2,
    skill: 'champion',
    blue: bot('tree-lifter', 'P-HIT', 'P-CROSS', 'P-WALL'),
    red: bot('tree-lifter', 'P-HIT', 'P-TOUCH'),
  },
  {
    seed: 8,
    skill: 'champion',
    blue: bot('class-bot-plus', 'P-TOUCH', 'P-HIT', 'P-WALL'),
    red: bot('roller-tube', 'P-CARRY', 'P-CROSS', 'P-TREE'),
  },
  {
    seed: 5,
    skill: 'champion',
    blue: bot('tree-lifter', 'P-FIELD', 'P-CROSS'),
    red: bot('class-bot-plus', 'P-HIT', 'P-TOUCH', 'P-LOOSE'),
  },
  {
    seed: 8,
    skill: 'regular',
    blue: bot('roller-tube', 'P-FIELD', 'P-HIT', 'P-LOOSE'),
    red: bot('tree-lifter', 'P-CROSS', 'P-HIT', 'P-WALL'),
  },
  {
    seed: 1,
    skill: 'champion',
    blue: bot('class-bot-plus', 'P-HIT', 'P-CROSS', 'P-TREE'),
    red: bot('tree-lifter', 'P-HIT', 'P-CROSS', 'P-LOOSE'),
  },
  {
    seed: 1,
    skill: 'champion',
    blue: bot('tree-lifter', 'P-HIT', 'P-TOUCH', 'P-LOOSE', 'P-WALL'),
    red: bot('roller-tube', 'P-CARRY', 'P-HIT', 'P-FIELD'),
  },
  {
    seed: 3,
    skill: 'champion',
    blue: bot('roller-tube', 'P-CARRY', 'P-HIT', 'P-TOUCH', 'P-TREE'),
    red: bot('roller-tube', 'P-CROSS', 'P-CARRY', 'P-HIT', 'P-LOOSE'),
  },
  {
    seed: 5,
    skill: 'champion',
    blue: bot('class-bot-plus', 'P-CROSS', 'P-HIT', 'P-TOUCH', 'P-WALL', 'P-LOOSE'),
    red: bot('roller-tube', 'P-FIELD', 'P-CARRY', 'P-HIT', 'P-TREE'),
  },
];
