/** The bot: it plays whole matches by itself, on three levels. */
import { BotDriver } from './driver';
import { SKILL_LEVELS } from './skills';
import type { Pace } from '../types';
import type { Bot, BotOptions, BotSkill } from './types';

export const BOT_SKILLS = ['rookie', 'regular', 'champion'] as const;

/** The robot speed of each level. Whoever plays against it should know that. */
export const BOT_PACES: Record<BotSkill, Pace> = {
  rookie: 'calm',
  regular: 'normal',
  champion: 'full',
};

/** A bot for one match. The same options and the same match give the same moves. */
export const createBot = ({ skill, ...options }: BotOptions): Bot =>
  new BotDriver({ pace: BOT_PACES[skill], ...options, level: SKILL_LEVELS[skill] });

export { BUILDING_PLANS, type BuildingPlan } from './building-plan';
export type { Bot, BotSkill } from './types';
