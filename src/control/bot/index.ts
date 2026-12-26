import { BotDriver } from './driver';
import { SKILLS } from './skills';
import type { Bot, BotOptions } from './types';

export const BOT_SKILLS = ['rookie', 'regular', 'champion'] as const;

/** A bot for one match. The same options and the same match give the same moves. */
export const createBot = ({ skill, ...options }: BotOptions): Bot =>
  new BotDriver({ ...options, level: SKILLS[skill], pace: 'full' });

export type * from './types';
