import { BotDriver } from './driver';
import { SKILLS } from './skills';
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
  new BotDriver({ ...options, level: SKILLS[skill], pace: BOT_PACES[skill] });

export type * from './types';
