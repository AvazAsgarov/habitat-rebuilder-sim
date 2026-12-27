/** The matches that a student judges, one after the other. */
import type { BotSkill } from '../../control/bot/types';
import type { Team } from '../../spec/field';
import type { RuleId } from '../../spec/rules';
import fingerprints from './fingerprints.json' with { type: 'json' };
import seeds from './seeds.json' with { type: 'json' };

/** One bot, and what it does wrong on purpose. */
export interface CarelessTeam {
  readonly robotId: string;
  readonly careless: readonly RuleId[];
}

export interface JudgedMatch extends Readonly<Record<Team, CarelessTeam>> {
  readonly skill: BotSkill;
}

const bot = (robotId: string, ...careless: RuleId[]): CarelessTeam => ({ robotId, careless });

/** From a quiet one to busy ones. Together they have every kind of mistake. */
export const MATCHES: readonly JudgedMatch[] = [
  {
    skill: 'regular',
    blue: bot('class-bot-plus', 'P-CROSS', 'P-TOUCH'),
    red: bot('tree-lifter', 'P-TOUCH', 'P-CROSS', 'P-LOOSE'),
  },
  {
    skill: 'champion',
    blue: bot('roller-tube', 'P-CARRY', 'P-CROSS', 'P-TREE'),
    red: bot('class-bot-plus', 'P-CROSS', 'P-TOUCH'),
  },
  {
    skill: 'champion',
    blue: bot('tree-lifter', 'P-HIT', 'P-CROSS', 'P-WALL'),
    red: bot('tree-lifter', 'P-HIT', 'P-TOUCH'),
  },
  {
    skill: 'champion',
    blue: bot('class-bot-plus', 'P-TOUCH', 'P-HIT', 'P-WALL'),
    red: bot('roller-tube', 'P-CARRY', 'P-CROSS', 'P-TREE'),
  },
  {
    skill: 'champion',
    blue: bot('tree-lifter', 'P-FIELD', 'P-CROSS', 'P-HELD'),
    red: bot('class-bot-plus', 'P-HIT', 'P-TOUCH', 'P-LOOSE'),
  },
  {
    skill: 'regular',
    blue: bot('roller-tube', 'P-FIELD', 'P-HIT', 'P-LOOSE'),
    red: bot('tree-lifter', 'P-CROSS', 'P-HIT', 'P-WALL'),
  },
  {
    skill: 'champion',
    blue: bot('class-bot-plus', 'P-HIT', 'P-CROSS', 'P-TREE'),
    red: bot('tree-lifter', 'P-HIT', 'P-CROSS', 'P-LOOSE'),
  },
  {
    skill: 'champion',
    blue: bot('tree-lifter', 'P-HIT', 'P-TOUCH', 'P-LOOSE', 'P-WALL'),
    red: bot('roller-tube', 'P-CARRY', 'P-HIT', 'P-FIELD'),
  },
  {
    skill: 'champion',
    blue: bot('roller-tube', 'P-CARRY', 'P-HIT', 'P-TOUCH', 'P-TREE'),
    red: bot('roller-tube', 'P-CROSS', 'P-CARRY', 'P-HIT', 'P-LOOSE'),
  },
  {
    skill: 'champion',
    blue: bot('class-bot-plus', 'P-CROSS', 'P-HIT', 'P-TOUCH', 'P-WALL', 'P-LOOSE'),
    red: bot('roller-tube', 'P-FIELD', 'P-CARRY', 'P-HIT', 'P-TREE'),
  },
];

/**
 * Where the pieces lie in each match, and so everything that happens in it. `npm run measure:judged`
 * takes the seed with which there is most to call.
 */
export const SEEDS: readonly number[] = seeds;

/** Names each match by what there is to call in it. The same command writes them. */
export const FINGERPRINTS: readonly string[] = fingerprints;
